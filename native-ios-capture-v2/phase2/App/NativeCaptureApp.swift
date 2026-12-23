import SwiftUI
import UniformTypeIdentifiers

@main
struct NativeCaptureApp: App {
    var body: some Scene { WindowGroup { NativeCalculatorView() } }
}

struct BackupDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var text: String
    init(text: String) { self.text = text }
    init(configuration: ReadConfiguration) throws {
        text = String(decoding: configuration.file.regularFileContents ?? Data(), as: UTF8.self)
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: Data(text.utf8))
    }
}

@MainActor
struct NativeCalculatorView: View {
    @StateObject private var host = CalculatorHost()
    @ObservedObject private var captures = NativeCaptureStore.shared
    @State private var ready = false
    @State private var delivering = false
    @State private var importing = false
    @State private var importingBackup = false
    @State private var exporting = false
    @State private var backup = BackupDocument(text: "")
    @State private var status = "กำลังเปิด XLab V6.0.6 ภายในเครื่อง"

    var body: some View {
        VStack(spacing: 4) {
            HStack {
                Button("นำเข้าภาพ") { importingBackup = false; importing = true }
                Button("Import JSON") { importingBackup = true; importing = true }.disabled(!ready)
                Button("Export JSON") {
                    Task {
                        do { backup = BackupDocument(text: try await host.exportBackup()); exporting = true }
                        catch { status = error.localizedDescription }
                    }
                }.disabled(!ready)
            }.font(.caption)
            Text(status).font(.caption).accessibilityIdentifier("native-status")
            CalculatorWebView(host: host)
        }
        .task {
            do { try await host.prepare(); ready = true; status = "พร้อมรับ Screenshot จาก Shortcut"; await deliverLatest() }
            catch { status = error.localizedDescription }
        }
        .onChange(of: captures.pending?.id) { _, _ in Task { await deliverLatest() } }
        .fileImporter(isPresented: $importing, allowedContentTypes: importingBackup ? [.json] : [.image]) { result in
            Task {
                do {
                    let url = try result.get()
                    let scoped = url.startAccessingSecurityScopedResource()
                    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                    let data = try Data(contentsOf: url)
                    if importingBackup {
                        try await host.importBackup(String(decoding: data, as: UTF8.self))
                        status = "Merge ข้อมูลแล้ว · ค่าที่มีอยู่คงเดิม"
                    } else { try captures.receive(data); await deliverLatest() }
                } catch { status = error.localizedDescription }
            }
        }
        .fileExporter(isPresented: $exporting, document: backup, contentType: .json, defaultFilename: "xlab-native-backup") { result in
            if case .failure(let error) = result { status = error.localizedDescription }
        }
    }

    private func deliverLatest() async {
        guard ready, !delivering else { return }
        delivering = true
        defer { delivering = false }
        do {
            while let envelope = captures.pending {
                let result = try await host.send(envelope.png)
                guard result["status"] as? String == "delivered" else { break }
                try captures.acknowledge(envelope.id)
                status = "รับภาพแล้ว · กำลังอ่านข้อมูลในเครื่อง"
            }
        } catch { status = error.localizedDescription }
    }
}
