// The tool itself, which is JavaScript (`packages/tool`), in the system's own engine on a queue of its own: what it is joined to is
// `host` (`apps/macos/src/host.ts`). It is a part of this program's own code and signed with it: what stands beside the app on the disk is
// never run with the leaves the app has.
import Foundation
import JavaScriptCore
import MachO

final class Engine: @unchecked Sendable {
    private let queue = DispatchQueue(label: "engine", qos: .userInitiated)
    private let peer: Peer
    private let says: @Sendable (String) -> Void
    /// All of these are the queue's.
    private var context: JSContext?
    private var timers: [Int: DispatchWorkItem] = [:]
    private var timer = 0
    private let since = DispatchTime.now().uptimeNanoseconds

    init(peer: Peer, says: @escaping @Sendable (String) -> Void) { (self.peer, self.says) = (peer, says) }

    @MainActor func begins(over client: Client) {
        let client = Whose(client)
        queue.async { self.makes(client) }
    }

    func hears(_ line: String) { calls("hears", [line]) }
    func answers(_ id: Int, is said: Bool) { calls("answers", [id, said]) }

    func ends() {
        calls("ends", [])
        queue.async {
            for one in self.timers.values { one.cancel() }
            self.timers = [:]
            self.context = nil
        }
    }

    private func calls(_ name: String, _ args: [any Sendable]) {
        queue.async { _ = self.context?.objectForKeyedSubscript("served")?.invokeMethod(name, withArguments: args) }
    }

    /// The bundle of `apps/macos/src/main.ts`, which the linker has put into this program.
    private static func source() -> String? {
        guard let header = _dyld_get_image_header(0) else { return nil }
        var size: UInt = 0
        let whole = UnsafeRawPointer(header).assumingMemoryBound(to: mach_header_64.self)
        guard let from = getsectiondata(whole, "__TEXT", "__tool", &size) else { return nil }
        return String(decoding: UnsafeBufferPointer(start: from, count: Int(size)), as: UTF8.self)
    }

    private func makes(_ client: Whose) {
        guard let source = Self.source(), let context = JSContext(virtualMachine: JSVirtualMachine()), let host = JSValue(newObjectIn: context) else {
            return NSLog("the tool is not in this program")
        }
        self.context = context
        context.exceptionHandler = { _, error in NSLog("the tool: %@", error?.toString() ?? "") }
        for (name, part) in parts(client) { host.setObject(part, forKeyedSubscript: name as NSString) }
        context.globalObject.setObject(host, forKeyedSubscript: "host" as NSString)
        context.evaluateScript(source, withSourceURL: URL(string: "computer-use.js"))
    }

    private typealias Told = @convention(block) (Int, String, String, JSValue) -> Void

    private func parts(_ client: Whose) -> [String: Any] {
        let peer = peer
        let ask: Told = { [weak self] desk, what, args, done in
            self?.asks(client, desk, what, Data(args.utf8), done)
        }
        let release: @convention(block) (Int) -> Void = { desk in Self.onMain { client.one?.release(desk) } }
        let allow: @convention(block) (String) -> Void = { what in Self.onMain { client.one?.allow(what) } }
        let show: @convention(block) (JSValue) -> Void = { asked in
            let asked = asked.isString ? asked.toString() : nil
            Self.onMain { client.one?.show(asked) }
        }
        // The main one waits for nothing of this queue's.
        let isAway: @convention(block) () -> Bool = { DispatchQueue.main.sync { MainActor.assumeIsolated { client.one?.isAway ?? true } } }
        let name: @convention(block) () -> String = { peer.name }
        let isLet: @convention(block) () -> Bool = { Leaves.isLet(peer) }
        let lets: @convention(block) () -> Void = { Leaves.lets(peer) }
        let reply: @convention(block) (String) -> Void = { [says] in says($0) }
        let warn: @convention(block) (String) -> Void = { NSLog("%@", $0) }
        let parts: [String: Any] = [
            "ask": ask, "release": release, "allow": allow, "show": show, "isAway": isAway, "client": name, "isLet": isLet, "lets": lets, "reply": reply, "warn": warn,
        ]
        return parts.merging(clock()) { one, _ in one }
    }

    private func clock() -> [String: Any] {
        let now: @convention(block) () -> Double = { [since] in Double(DispatchTime.now().uptimeNanoseconds - since) / 1e6 }
        let after: @convention(block) (Double, JSValue) -> Int = { [weak self] ms, work in self?.waits(ms, work) ?? 0 }
        let clear: @convention(block) (Int) -> Void = { [weak self] timer in self?.timers.removeValue(forKey: timer)?.cancel() }
        return ["now": now, "after": after, "clear": clear]
    }

    private func waits(_ ms: Double, _ work: JSValue) -> Int {
        timer += 1
        let number = timer
        let item = DispatchWorkItem { [weak self] in
            guard self?.timers.removeValue(forKey: number) != nil else { return }
            work.call(withArguments: [])
        }
        timers[number] = item
        // No day is longer than what a program may wait, and a number that is none is at once.
        queue.asyncAfter(deadline: .now() + (ms.isFinite ? min(max(0, ms), 86_400_000) : 0) / 1000, execute: item)
        return number
    }

    private func asks(_ client: Whose, _ desk: Int, _ what: String, _ args: Data, _ done: JSValue) {
        let back = Back(done)
        Self.onMain { [queue] in
            let told: @MainActor (Result<Data, Words>) -> Void = { came in
                queue.async {
                    switch came {
                    case let .success(answer): back.done.call(withArguments: [false, String(decoding: answer, as: UTF8.self)])
                    case let .failure(why): back.done.call(withArguments: [true, why.said])
                    }
                }
            }
            guard let client = client.one else { return told(.failure(.closed)) }
            client.ask(desk, what, args, told)
        }
    }

    private static func onMain(_ work: @escaping @MainActor @Sendable () -> Void) { DispatchQueue.main.async { MainActor.assumeIsolated(work) } }

    /// The server it is of, for as long as that is on the line.
    private final class Whose: @unchecked Sendable {
        @MainActor private(set) weak var one: Client?
        @MainActor init(_ one: Client) { self.one = one }
    }

    /// A function of the engine's on its way through the main queue, which does nothing with it.
    private struct Back: @unchecked Sendable {
        let done: JSValue
        init(_ done: JSValue) { self.done = done }
    }
}
