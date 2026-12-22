import XCTest
import UIKit
import AppIntents
import UniformTypeIdentifiers
@testable import XLabCaptureVerification

final class CaptureVerificationTests: XCTestCase {
    @MainActor
    private func png() -> Data {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        return UIGraphicsImageRenderer(size: CGSize(width: 430, height: 200), format: format).pngData { context in
            UIColor.systemBlue.setFill()
            context.cgContext.fill(CGRect(x: 0, y: 0, width: 430, height: 200))
        }
    }

    @MainActor
    func testIntentFileReceivesScreenshotBytes() async throws {
        let bytes = png()
        var intent = ReceiveScreenshotIntent()
        intent.screenshot = IntentFile(data: bytes, filename: "screenshot.png", type: .png)
        _ = try await intent.perform()
        XCTAssertNotNil(CapturePreviewStore.shared.image)
        XCTAssertEqual(CapturePreviewStore.shared.image?.size.width, 430)
        let firstID = CapturePreviewStore.shared.captureID
        _ = try await intent.perform()
        XCTAssertNotEqual(CapturePreviewStore.shared.captureID, firstID)
    }

    @MainActor
    func testTwoCapturesReuseWebViewAndFileImport() async throws {
        let host = WebCaptureHost()
        let original = host.webView
        try await host.prepare()
        for _ in 0..<2 {
            let result = try await host.send(png())
            XCTAssertEqual(result["status"] as? String, "delivered")
            XCTAssertEqual(result["width"] as? Int, 430)
        }
        XCTAssertTrue(host.webView === original)
        let count = try await host.webView.evaluateJavaScript("window.importCount")
        XCTAssertEqual(count as? Int, 2)
        let type = try await host.webView.evaluateJavaScript("window.lastFileType")
        XCTAssertEqual(type as? String, "image/png")
    }

    @MainActor
    func testInvalidCaptureIsRejected() async throws {
        XCTAssertThrowsError(try CapturePreviewStore.shared.receive(Data("bad".utf8)))
        let host = WebCaptureHost()
        try await host.prepare()
        do {
            _ = try await host.send(Data("bad".utf8))
            XCTFail("Invalid PNG was accepted")
        } catch { /* Expected JavaScript rejection. */ }
    }
}
