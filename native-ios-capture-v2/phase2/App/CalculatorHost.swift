import SwiftUI
import WebKit

@MainActor
final class CalculatorHost: NSObject, ObservableObject, WKNavigationDelegate {
    let webView: WKWebView
    private var navigation: CheckedContinuation<Void, Error>?
    private var ready = false

    override init() {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        webView.navigationDelegate = self
    }

    func prepare() async throws {
        if ready { return }
        try await LocalAssetServer.shared.start()
        let rules = """
        [{"trigger":{"url-filter":"^https?://"},"action":{"type":"block"}},
         {"trigger":{"url-filter":"^http://127\\\\.0\\\\.0\\\\.1:18766/"},"action":{"type":"ignore-previous-rules"}}]
        """
        let list = try await WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "xlab-local-only", encodedContentRuleList: rules)
        if let list { webView.configuration.userContentController.add(list) }
        try await withCheckedThrowingContinuation { continuation in
            navigation = continuation
            webView.load(URLRequest(url: URL(string: "http://127.0.0.1:18766/v5/")!))
        }
        for _ in 0..<900 {
            if (try await webView.evaluateJavaScript("Boolean(document.querySelector('#inputs[data-v5-ready]'))")) as? Bool == true {
                let url = Bundle.main.url(forResource: "image-handoff", withExtension: "mjs")!
                let source = try String(contentsOf: url, encoding: .utf8).replacingOccurrences(of: "export function", with: "function")
                _ = try await webView.evaluateJavaScript(source + "\nwindow.receiveNative = createImageHandoff(document.querySelector('#photo'));window.nativeImportCount=0;document.querySelector('#photo').addEventListener('change',()=>window.nativeImportCount++,true);true;")
                ready = true
                return
            }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        throw CaptureFailure.pageNotReady
    }

    static func isCalculatorURL(_ url: URL?) -> Bool {
        guard let url else { return false }
        return url.scheme == "http" && url.host == "127.0.0.1" &&
            url.port == Int(LocalAssetServer.port) && ["/v5", "/v5/"].contains(url.path)
    }

    func send(_ bytes: Data) async throws -> [String: Any] {
        if !ready || !Self.isCalculatorURL(webView.url) {
            ready = false
            try await prepare()
        }
        let value = try await webView.callAsyncJavaScript("return await window.receiveNative({base64: data,mime:'image/png'});", arguments: ["data": bytes.base64EncodedString()], in: nil, contentWorld: .page)
        return value as? [String: Any] ?? [:]
    }

    func exportBackup() async throws -> String {
        try await webView.callAsyncJavaScript("return await (await import('/native/backup.mjs')).exportBackup();", arguments: [:], in: nil, contentWorld: .page) as? String ?? ""
    }

    func importBackup(_ text: String) async throws {
        _ = try await webView.callAsyncJavaScript("return await (await import('/native/backup.mjs')).importBackup(text);", arguments: ["text": text], in: nil, contentWorld: .page)
        ready = false
        try await prepare()
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        let url = navigationAction.request.url
        return url?.host == "127.0.0.1" && url?.port == Int(LocalAssetServer.port) ? .allow : .cancel
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { self.navigation?.resume(); self.navigation = nil }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        self.navigation?.resume(throwing: error); self.navigation = nil
    }
}

struct CalculatorWebView: UIViewRepresentable {
    let host: CalculatorHost
    func makeUIView(context: Context) -> WKWebView { host.webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
