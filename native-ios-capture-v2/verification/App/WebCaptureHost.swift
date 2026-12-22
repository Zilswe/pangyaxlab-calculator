import SwiftUI
import WebKit

@MainActor
final class WebCaptureHost: NSObject, ObservableObject, WKNavigationDelegate {
    let webView = WKWebView(frame: .zero)
    private var navigation: CheckedContinuation<Void, Error>?

    func prepare() async throws {
        webView.navigationDelegate = self
        try await withCheckedThrowingContinuation { continuation in
            navigation = continuation
            webView.loadHTMLString("""
                <meta name="viewport" content="width=device-width">
                <input id="photo" type="file" accept="image/*">
                <p id="status">Capture verification host</p>
                <script>
                window.importCount = 0;
                document.querySelector('#photo').addEventListener('change', event => {
                  window.importCount++;
                  window.lastFileType = event.target.files[0].type;
                  document.querySelector('#status').textContent = 'Imported ' + window.importCount;
                });
                </script>
                """, baseURL: nil)
        }
        let path = Bundle.main.url(forResource: "image-handoff", withExtension: "mjs")!
        let source = try String(contentsOf: path, encoding: .utf8)
            .replacingOccurrences(of: "export function", with: "function")
        _ = try await webView.evaluateJavaScript(source + "\nwindow.receiveNative = createImageHandoff(document.querySelector('#photo')); true;")
    }

    func send(_ data: Data) async throws -> [String: Any] {
        let result = try await webView.callAsyncJavaScript(
            "return await window.receiveNative({base64: bytes, mime: 'image/png'});",
            arguments: ["bytes": data.base64EncodedString()],
            in: nil, contentWorld: .page)
        return result as? [String: Any] ?? [:]
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        self.navigation?.resume()
        self.navigation = nil
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        self.navigation?.resume(throwing: error)
        self.navigation = nil
    }
}

struct CaptureWebView: UIViewRepresentable {
    let host: WebCaptureHost
    func makeUIView(context: Context) -> WKWebView { host.webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
