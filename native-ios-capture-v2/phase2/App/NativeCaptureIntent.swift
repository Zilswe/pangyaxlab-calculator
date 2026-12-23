import AppIntents
import SwiftUI
import UIKit

struct CaptureEnvelope: Codable {
    let id: UUID
    let png: Data
}

@MainActor
final class NativeCaptureStore: ObservableObject {
    static let shared = NativeCaptureStore()
    @Published private(set) var pending: CaptureEnvelope?
    private(set) var latestReceivedID: UUID?
    private let file: URL

    init(directory: URL? = nil) {
        let root = directory ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        file = root.appendingPathComponent("pending-native-capture.json")
        if let data = try? Data(contentsOf: file) { pending = try? JSONDecoder().decode(CaptureEnvelope.self, from: data) }
    }

    func receive(_ bytes: Data) throws {
        guard let image = UIImage(data: bytes), let png = image.pngData() else { throw CaptureFailure.invalidImage }
        let envelope = CaptureEnvelope(id: UUID(), png: png)
        try JSONEncoder().encode(envelope).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        var url = file
        var values = URLResourceValues(); values.isExcludedFromBackup = true
        try url.setResourceValues(values)
        latestReceivedID = envelope.id
        pending = envelope
    }

    func acknowledge(_ id: UUID) throws {
        guard pending?.id == id else { return }
        try FileManager.default.removeItem(at: file)
        pending = nil
    }
}

enum CaptureFailure: Error { case invalidImage, missingResources, pageNotReady }

struct ReceiveNativeScreenshotIntent: AppIntent {
    static var title: LocalizedStringResource = "Screenshot → XLab Calculator"
    static var supportedModes: IntentModes { .foreground }
    @Parameter(title: "Screenshot") var screenshot: IntentFile
    func perform() async throws -> some IntentResult {
        let bytes = screenshot.data
        try await MainActor.run { try NativeCaptureStore.shared.receive(bytes) }
        return .result()
    }
}
