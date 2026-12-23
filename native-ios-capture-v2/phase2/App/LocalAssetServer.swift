import Foundation
import Network

// GET-only loopback origin. No screenshot or history is posted to this server.
final class LocalAssetServer {
    static let shared = LocalAssetServer()
    static let port: UInt16 = 18766
    private let queue = DispatchQueue(label: "xlab.local-assets")
    private var listener: NWListener?
    private let root = Bundle.main.url(forResource: "Calculator", withExtension: nil)!

    @MainActor private var startup: Task<Void, Error>?

    @MainActor
    func start() async throws {
        if let startup { return try await startup.value }
        let task = Task { try await self.startListener() }
        startup = task
        try await task.value
    }

    private func startListener() async throws {
        if listener != nil { return }
        let parameters = NWParameters.tcp
        parameters.requiredLocalEndpoint = .hostPort(host: .ipv4(.loopback), port: .any)
        let server = try NWListener(using: parameters, on: NWEndpoint.Port(rawValue: Self.port)!)
        listener = server
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            var resumed = false
            server.stateUpdateHandler = { state in
                guard !resumed else { return }
                switch state {
                case .ready: print("XLab loopback ready on port \(server.port?.rawValue ?? 0)"); resumed = true; continuation.resume()
                case .failed(let error): resumed = true; continuation.resume(throwing: error)
                default: break
                }
            }
            server.newConnectionHandler = { [weak self] connection in
                connection.start(queue: self?.queue ?? .global())
                self?.read(connection, buffer: Data())
            }
            server.start(queue: queue)
        }
    }

    private func read(_ connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, complete, error in
            guard let self else { connection.cancel(); return }
            var bytes = buffer
            if let data { bytes.append(data) }
            guard bytes.count <= 65536, error == nil else { connection.cancel(); return }
            if bytes.range(of: Data("\r\n\r\n".utf8)) == nil {
                if !complete { self.read(connection, buffer: bytes) } else { connection.cancel() }
                return
            }
            let line = String(decoding: bytes, as: UTF8.self).components(separatedBy: "\r\n")[0].split(separator: " ")
            guard line.count >= 2, line[0] == "GET",
                  let parts = URLComponents(string: "http://127.0.0.1" + String(line[1])) else {
                self.reply(connection, status: "405 Method Not Allowed", body: Data(), mime: "text/plain"); return
            }
            var path = parts.path
            if path.hasSuffix("/") { path += "index.html" }
            let file = self.root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
            guard file.path.hasPrefix(self.root.standardizedFileURL.path + "/"),
                  let body = try? Data(contentsOf: file) else {
                self.reply(connection, status: "404 Not Found", body: Data(), mime: "text/plain"); return
            }
            let mime = ["html":"text/html", "mjs":"application/javascript", "js":"application/javascript",
                        "json":"application/json", "wasm":"application/wasm", "png":"image/png",
                        "css":"text/css", "gz":"application/gzip"][file.pathExtension] ?? "application/octet-stream"
            self.reply(connection, status: "200 OK", body: body, mime: mime)
        }
    }

    private func reply(_ connection: NWConnection, status: String, body: Data, mime: String) {
        var response = Data("HTTP/1.1 \(status)\r\nContent-Type: \(mime)\r\nContent-Length: \(body.count)\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n".utf8)
        response.append(body)
        connection.send(content: response, completion: .contentProcessed { _ in connection.cancel() })
    }
}
