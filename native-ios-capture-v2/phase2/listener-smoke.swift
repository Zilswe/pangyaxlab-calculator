// Fast native Network.framework check before booting a Simulator.
import Foundation
import Network

let parameters = NWParameters.tcp
parameters.requiredLocalEndpoint = .hostPort(host: .ipv4(.loopback), port: .any)
let listener = try NWListener(using: parameters, on: 18766)
let completed = DispatchSemaphore(value: 0)
var ready = false
listener.stateUpdateHandler = { state in
    switch state {
    case .ready:
        ready = listener.port?.rawValue == 18766
        print("Loopback listener ready: \(listener.port?.rawValue ?? 0)")
        completed.signal()
    case .failed(let error):
        print("Loopback listener failed: \(error)")
        completed.signal()
    default: break
    }
}
listener.start(queue: .global())
let result = completed.wait(timeout: .now() + 10)
listener.cancel()
guard result == .success && ready else { exit(1) }
