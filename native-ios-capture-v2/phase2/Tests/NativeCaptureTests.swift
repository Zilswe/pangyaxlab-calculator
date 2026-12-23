import XCTest
import UIKit
import AppIntents
import UniformTypeIdentifiers
@testable import XLabNativeCapture

final class NativeCaptureTests: XCTestCase {
    @MainActor
    private func png(_ index: Int = 0) -> Data {
        let format = UIGraphicsImageRendererFormat(); format.scale = 1
        return UIGraphicsImageRenderer(size: CGSize(width: 320, height: 150), format: format).pngData { context in
            UIColor(red: CGFloat(index % 30) / 30, green: 0.2, blue: 0.4, alpha: 1).setFill()
            context.cgContext.fill(CGRect(x: 0, y: 0, width: 320, height: 150))
        }
    }

    @MainActor
    func testThirtyCapturesUseOriginalCalculatorAndSameWebView() async throws {
        executionTimeAllowance = 240
        XCTAssertTrue(CalculatorHost.isCalculatorURL(URL(string: "http://127.0.0.1:18766/v5/")))
        XCTAssertTrue(CalculatorHost.isCalculatorURL(URL(string: "http://127.0.0.1:18766/v5")))
        XCTAssertFalse(CalculatorHost.isCalculatorURL(URL(string: "http://127.0.0.1:18766/v4/")))
        let host = CalculatorHost()
        let webView = host.webView
        try await host.prepare()
        try await host.prepare()
        let title = try await host.webView.evaluateJavaScript("document.title")
        XCTAssertEqual(title as? String, "PangyaXlab V6.0.6")
        for index in 0..<30 {
            let result = try await host.send(png(index))
            XCTAssertEqual(result["status"] as? String, "delivered", "capture \(index)")
            let count = try await host.webView.evaluateJavaScript("window.nativeImportCount")
            XCTAssertEqual(count as? Int, index + 1, "page must not reload after capture \(index)")
        }
        let count = try await host.webView.evaluateJavaScript("window.nativeImportCount")
        XCTAssertEqual(count as? Int, 30)
        XCTAssertTrue(host.webView === webView)
        let importControls = try await host.webView.evaluateJavaScript("Boolean(document.querySelector('#photo') && document.querySelector('#clipboard-image'))")
        XCTAssertEqual(importControls as? Bool, true)
    }

    @MainActor
    func testCalculationParityWithPinnedV606() async throws {
        let host = CalculatorHost()
        try await host.prepare()
        let values = try await host.webView.callAsyncJavaScript("""
            const fields={club:'1W',shot:'dunk',ps:'0',clubDistance:'300',spin:'',actualSpin:'',distance:'224.42',height:'-3.41',wind:'4',angle:'80.9',slope:'0',lie:'100',resolution:'1'};
            for(const [id,value] of Object.entries(fields)) document.getElementById(id).value=value;
            document.getElementById('distance').dispatchEvent(new Event('input',{bubbles:true}));
            return JSON.parse(document.getElementById('technical').textContent);
            """, arguments: [:], in: nil, contentWorld: .page) as! [String: Any]
        XCTAssertEqual(values["caliper"] as! Double, 257.5, accuracy: 1e-9)
        XCTAssertEqual(values["percent"] as! Double, 85.72934557009023, accuracy: 1e-9)
        XCTAssertEqual(values["spin"] as! Double, 10.311265922410174, accuracy: 1e-9)
        XCTAssertEqual(values["hwi"] as! Double, 3.188014094899608, accuracy: 1e-9)
        XCTAssertEqual(values["pbScreen"] as! Double, 12.536554716838292, accuracy: 1e-9)
        XCTAssertEqual(values["aimScreen"] as! Double, 1.039033587617825, accuracy: 1e-9)
    }

    @MainActor
    func testColdPendingIntentAndStaleAcknowledgment() async throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let first = NativeCaptureStore(directory: directory)
        try first.receive(png())
        let firstID = first.pending!.id
        let restored = NativeCaptureStore(directory: directory)
        XCTAssertEqual(restored.pending?.id, firstID)
        try restored.receive(png(2))
        try restored.acknowledge(firstID)
        XCTAssertNotNil(restored.pending)
        try restored.acknowledge(restored.pending!.id)
        XCTAssertNil(NativeCaptureStore(directory: directory).pending)
        var intent = ReceiveNativeScreenshotIntent()
        intent.screenshot = IntentFile(data: png(), filename: "screenshot.png", type: .png)
        let before = NativeCaptureStore.shared.latestReceivedID
        _ = try await intent.perform()
        XCTAssertNotEqual(NativeCaptureStore.shared.latestReceivedID, before)
    }

    @MainActor
    func testBackupMergesProfilesAndHistoryWithoutReplacement() async throws {
        let host = CalculatorHost()
        try await host.prepare()
        let result = try await host.webView.callAsyncJavaScript("""
            const module=await import('/native/backup.mjs');
            const key='pangyaxlab.v5.clubSet.v1';
            localStorage.setItem(key,JSON.stringify({'1W':{base:300}}));
            const backup=JSON.parse(await module.exportBackup());
            backup.local[key]=JSON.stringify({'1W':{base:320},'2W':{base:280}});
            backup.local['pangyaxlab.windReader.shotLearning.v1']=JSON.stringify({shots:[{id:'synthetic-native-test'}]});
            await module.importBackup(JSON.stringify(backup));
            await module.importBackup(JSON.stringify(backup));
            return {profile:JSON.parse(localStorage.getItem(key)),shots:JSON.parse(localStorage.getItem('pangyaxlab.windReader.shotLearning.v1')).shots};
            """, arguments: [:], in: nil, contentWorld: .page) as! [String: Any]
        let profile = result["profile"] as! [String: [String: Any]]
        XCTAssertEqual(profile["1W"]?["base"] as? Int, 300)
        XCTAssertEqual(profile["2W"]?["base"] as? Int, 280)
        XCTAssertEqual((result["shots"] as! [[String: Any]]).filter { $0["id"] as? String == "synthetic-native-test" }.count, 1)
    }
}
