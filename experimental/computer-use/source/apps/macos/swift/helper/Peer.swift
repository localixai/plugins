// Who has connected: this user, or nobody; and the program the person knows it by. The server itself is run by Node, as half of all
// programs are, so it is known by who has started it: the first of those before it that is a program of its own and no shell or
// interpreter. What the system has signed it as tells it from every other, and is what the person's word is kept by.
import AppKit
import Security

struct Peer: Sendable {
    /// What the person knows it by.
    let name: String
    /// What their word on it is kept by; none, it is a program nobody can tell from another, and is asked about each time.
    let key: String?
    /// The apps it was started from: the person who is in one of them is at their talk with the agent.
    let apps: Set<pid_t>

    init(name: String, key: String?, apps: Set<pid_t>) { (self.name, self.key, self.apps) = (name, key, apps) }

    /// None, where it is another user's, or is not to be known.
    init?(of socket: Int32) {
        var token = audit_token_t()
        var size = socklen_t(MemoryLayout<audit_token_t>.size)
        guard getsockopt(socket, SOL_LOCAL, LOCAL_PEERTOKEN, &token, &size) == 0, token.val.1 == geteuid() else { return nil }
        self.init(startedAs: pid_t(bitPattern: token.val.5))
    }

    init(startedAs pid: pid_t) {
        // Whoever came by itself, and through no server of the plugin's, is known by what it is.
        let line = [pid] + Self.before(pid)
        let apps = line.filter { NSRunningApplication(processIdentifier: $0)?.activationPolicy == .regular }
        let programs = line.compactMap(Program.init).filter { !$0.isRunner }
        let one = programs.first
        self.init(name: one?.name ?? "An unknown program", key: one?.key, apps: Set(apps))
    }

    /// Whoever started it, and whoever started that, up to the system's own first.
    private static func before(_ pid: pid_t) -> [pid_t] {
        var (line, now) = ([pid_t](), parent(of: pid))
        while let one = now, one > 1, line.count < 32, !line.contains(one) {
            line.append(one)
            now = parent(of: one)
        }
        return line
    }

    private static func parent(of pid: pid_t) -> pid_t? {
        var (info, size) = (kinfo_proc(), MemoryLayout<kinfo_proc>.stride)
        var name = [CTL_KERN, KERN_PROC, KERN_PROC_PID, pid]
        guard sysctl(&name, 4, &info, &size, nil, 0) == 0, size > 0 else { return nil }
        return info.kp_eproc.e_ppid
    }
}

/// A program that runs, as the system has it on the disk and signed.
struct Program {
    let path: String
    let id: String?
    let team: String?
    let isApple: Bool
    private let hash: String?

    /// What runs what it is told, of which it says nothing who told it: shells, interpreters, and what starts others.
    private static let runners: Set = [
        "node", "bun", "deno", "npm", "npx", "pnpm", "yarn", "uv", "uvx", "ruby", "perl", "sh", "bash", "zsh", "fish", "dash", "env", "login",
        "tmux", "screen", "sudo", "su", "sshd", "sshd-session", "open", "xargs", "nohup", "time", "script", "expect",
    ]

    init?(_ pid: pid_t) {
        var (code, still): (SecCode?, SecStaticCode?) = (nil, nil)
        let about = [kSecGuestAttributePid: pid] as CFDictionary
        var info: CFDictionary?
        if SecCodeCopyGuestWithAttributes(nil, about, [], &code) == errSecSuccess, let code,
           // One that was changed since it was signed is not what it says.
           SecCodeCheckValidity(code, [], nil) == errSecSuccess, SecCodeCopyStaticCode(code, [], &still) == errSecSuccess, let still {
            SecCodeCopySigningInformation(still, SecCSFlags(rawValue: kSecCSSigningInformation), &info)
        }
        let told = info as? [String: Any] ?? [:]
        var room = [CChar](repeating: 0, count: 4096)
        let size = proc_pidpath(pid, &room, UInt32(room.count))
        guard size > 0 else { return nil }
        self.init(
            path: String(decoding: room.prefix(Int(size)).map(UInt8.init(bitPattern:)), as: UTF8.self), id: told[kSecCodeInfoIdentifier as String] as? String, team: told[kSecCodeInfoTeamIdentifier as String] as? String,
            isApple: told[kSecCodeInfoPlatformIdentifier as String] != nil,
            hash: (told[kSecCodeInfoUnique as String] as? Data)?.map { String(format: "%02x", $0) }.joined()
        )
    }

    init(path: String, id: String?, team: String?, isApple: Bool = false, hash: String? = nil) {
        (self.path, self.id, self.team, self.isApple, self.hash) = (path, id, team, isApple, hash)
    }

    private var file: String { (path as NSString).lastPathComponent }

    var isRunner: Bool {
        let file = file.lowercased()
        return Self.runners.contains(file) || file.hasPrefix("python")
    }

    /// The app it is a part of: of one in another, the outer one, which is what the person has started.
    private var app: URL? {
        let parts = path.components(separatedBy: "/")
        guard let at = parts.firstIndex(where: { $0.hasSuffix(".app") }) else { return nil }
        return URL(fileURLWithPath: parts[...at].joined(separator: "/"))
    }

    /// An app by its own name; a command by what it is signed as, since its file may be called by a number alone.
    var name: String {
        if let app {
            let bundle = Bundle(url: app)
            let told = ["CFBundleDisplayName", "CFBundleName"].lazy.compactMap { bundle?.object(forInfoDictionaryKey: $0) as? String }.first
            return told ?? app.deletingPathExtension().lastPathComponent
        }
        if team != nil, let last = id?.components(separatedBy: ".").last, !last.isEmpty { return last }
        return file
    }

    /// Who made it and what they call it; of one nobody has signed for, the very file it is. A terminal says nothing of whom it runs.
    var key: String? {
        if let id, Field.terminal(id) { return nil }
        if let id, let team { return "\(team).\(id)" }
        if let id, isApple { return "apple.\(id)" }
        return hash.map { "\(path)#\($0)" }
    }
}
