import SwiftUI

@main
struct CaptureVerificationApp: App {
    var body: some Scene {
        WindowGroup { VerificationView() }
    }
}

@MainActor
struct VerificationView: View {
    @StateObject private var host = WebCaptureHost()
    @ObservedObject private var capture = CapturePreviewStore.shared
    @State private var ready = false
    @State private var status = "Preparing verification host"

    var body: some View {
        VStack {
            Text(status)
            CapturePreviewView()
            CaptureWebView(host: host)
        }
        .task {
            do {
                try await host.prepare()
                ready = true
                await deliverLatest()
            } catch { status = error.localizedDescription }
        }
        .onChange(of: capture.captureID) { _, _ in
            Task { await deliverLatest() }
        }
    }

    private func deliverLatest() async {
        guard ready, let bytes = capture.image?.pngData() else { return }
        do {
            let result = try await host.send(bytes)
            status = String(describing: result)
        } catch { status = error.localizedDescription }
    }
}
