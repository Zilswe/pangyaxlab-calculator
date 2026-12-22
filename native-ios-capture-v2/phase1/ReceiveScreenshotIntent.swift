// Phase 1 sketch. Requires an iOS app target and Apple SDK validation.
import AppIntents
import SwiftUI
import UIKit

@MainActor
final class CapturePreviewStore: ObservableObject {
    static let shared = CapturePreviewStore()
    @Published private(set) var image: UIImage?
    @Published private(set) var captureID: UUID?

    func receive(_ data: Data) throws {
        guard let decoded = UIImage(data: data) else { throw CaptureError.invalidImage }
        image = decoded
        captureID = UUID()
    }
}

enum CaptureError: Error { case invalidImage }

@available(iOS 26.0, *)
struct ReceiveScreenshotIntent: AppIntent {
    static var title: LocalizedStringResource = "Receive Screenshot in XLab"
    static var supportedModes: IntentModes { .foreground }

    @Parameter(title: "Screenshot")
    var screenshot: IntentFile

    func perform() async throws -> some IntentResult {
        let bytes = screenshot.data
        try await MainActor.run { try CapturePreviewStore.shared.receive(bytes) }
        return .result()
    }
}

// The future app hosts this view in its existing scene.
@MainActor
struct CapturePreviewView: View {
    @ObservedObject private var store = CapturePreviewStore.shared
    var body: some View {
        if let image = store.image {
            Image(uiImage: image).resizable().scaledToFit()
        } else {
            Text("Run Take Screenshot → Receive Screenshot in XLab")
        }
    }
}
