import Foundation
import Darwin

let descriptor = socket(AF_INET, SOCK_STREAM, 0)
guard descriptor >= 0 else { exit(1) }
defer { close(descriptor) }
var address = sockaddr_in()
address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
address.sin_family = sa_family_t(AF_INET)
address.sin_port = UInt16(18766).bigEndian
address.sin_addr.s_addr = inet_addr("127.0.0.1")
let result = withUnsafePointer(to: &address) { pointer in
    pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
        Darwin.bind(descriptor, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
    }
}
guard result == 0 && listen(descriptor, 32) == 0 else {
    print("Loopback bind failed, errno=\(errno)")
    exit(1)
}
print("Loopback listener bound to 127.0.0.1:18766")
