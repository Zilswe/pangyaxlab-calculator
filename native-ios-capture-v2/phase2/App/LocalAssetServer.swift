import Foundation
import Darwin

// Immutable bundled assets only. Capture bytes and user storage never enter HTTP.
final class LocalAssetServer {
    static let shared = LocalAssetServer()
    static let port: UInt16 = 18766
    private let queue = DispatchQueue(label: "xlab.local-assets")
    private var source: DispatchSourceRead?
    private let root = Bundle.main.url(forResource: "Calculator", withExtension: nil)!

    @MainActor
    func start() async throws {
        if source != nil { return }
        let descriptor = socket(AF_INET, SOCK_STREAM, 0)
        guard descriptor >= 0 else { throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO) }
        var option: Int32 = 1
        setsockopt(descriptor, SOL_SOCKET, SO_REUSEADDR, &option, socklen_t(MemoryLayout.size(ofValue: option)))
        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_port = Self.port.bigEndian
        address.sin_addr.s_addr = inet_addr("127.0.0.1")
        let bound = withUnsafePointer(to: &address) { pointer in
            pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                Darwin.bind(descriptor, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
            }
        }
        guard bound == 0, listen(descriptor, 32) == 0 else {
            let error = POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO)
            close(descriptor)
            throw error
        }
        _ = fcntl(descriptor, F_SETFL, O_NONBLOCK)
        let source = DispatchSource.makeReadSource(fileDescriptor: descriptor, queue: queue)
        source.setEventHandler { [weak self] in
            while true {
                let client = accept(descriptor, nil, nil)
                if client < 0 { break }
                DispatchQueue.global(qos: .userInitiated).async { self?.serve(client) }
            }
        }
        source.setCancelHandler { close(descriptor) }
        self.source = source
        source.resume()
        print("XLab assets bound to 127.0.0.1:\(Self.port)")
    }

    private func serve(_ descriptor: Int32) {
        defer { close(descriptor) }
        var option: Int32 = 1
        setsockopt(descriptor, SOL_SOCKET, SO_NOSIGPIPE, &option, socklen_t(MemoryLayout.size(ofValue: option)))
        var timeout = timeval(tv_sec: 5, tv_usec: 0)
        setsockopt(descriptor, SOL_SOCKET, SO_RCVTIMEO, &timeout, socklen_t(MemoryLayout.size(ofValue: timeout)))
        _ = fcntl(descriptor, F_SETFL, 0)
        var request = Data()
        var buffer = [UInt8](repeating: 0, count: 4096)
        while request.range(of: Data("\r\n\r\n".utf8)) == nil {
            let count = recv(descriptor, &buffer, buffer.count, 0)
            if count <= 0 { return }
            request.append(contentsOf: buffer.prefix(count))
            if request.count > 65536 { return }
        }
        let line = String(decoding: request, as: UTF8.self).components(separatedBy: "\r\n")[0].split(separator: " ")
        guard line.count >= 2, line[0] == "GET",
              let parts = URLComponents(string: "http://127.0.0.1" + String(line[1])) else {
            reply(descriptor, status: "405 Method Not Allowed", body: Data(), mime: "text/plain"); return
        }
        var path = parts.path
        if path.hasSuffix("/") { path += "index.html" }
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path + "/"),
              let body = try? Data(contentsOf: file) else {
            reply(descriptor, status: "404 Not Found", body: Data(), mime: "text/plain"); return
        }
        let mime = ["html":"text/html", "mjs":"application/javascript", "js":"application/javascript",
                    "json":"application/json", "wasm":"application/wasm", "png":"image/png",
                    "css":"text/css", "gz":"application/gzip"][file.pathExtension] ?? "application/octet-stream"
        reply(descriptor, status: "200 OK", body: body, mime: mime)
    }

    private func reply(_ descriptor: Int32, status: String, body: Data, mime: String) {
        var response = Data("HTTP/1.1 \(status)\r\nContent-Type: \(mime)\r\nContent-Length: \(body.count)\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n".utf8)
        response.append(body)
        response.withUnsafeBytes { bytes in
            var offset = 0
            while offset < bytes.count {
                let count = Darwin.send(descriptor, bytes.baseAddress!.advanced(by: offset), bytes.count - offset, 0)
                if count <= 0 { return }
                offset += count
            }
        }
    }
}
