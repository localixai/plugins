// What is done in a window once it is known which one: a control acted on, keys pressed, and the hand they are done by.
import AppKit

@available(macOS 13, *)
extension Front {
    func act(_ ask: ActAsk, _ hand: Hand, _ seen: Seen) async throws(Words) -> String? {
        if let at = ask.at {
            try await press(ask.op, at, hand, seen)
            return nil
        }
        guard let ref = ask.ref else {
            guard ask.op == "insert" else { throw Words("to \(ask.op.first(20)) a control, its ref is needed") }
            return try await hand.insert(ask.value ?? "")
        }
        if seen.app.bundleIdentifier == Self.settings, ask.op != "hover" {
            let (node, window) = (try refs.node(ref, ask.epoch), seen.root)
            if await off({ Theirs.isSet(node, in: window) }) { throw Theirs.words }
        }
        return try await act(ask, on: ref, of: refs, hand)
    }

    func act(_ ask: ActAsk, on ref: String, of refs: Refs, _ hand: Hand) async throws(Words) -> String? {
        let node = try refs.node(ref, ask.epoch)
        // It may be named of another outline than the one it is dragged from.
        let to = ask.op == "drag" ? try refs.node(ask.value ?? "", nil) : nil
        if await off({ node.gone }) { throw Words("stale: the control is gone") }
        if await off({ Own.isIn(node) }) { throw Own.words }
        return try await hand.act(ask.op, on: node, to: to, ask.value ?? "", asked: ask.asked == true)
    }

    /// Presses where no control stands. The person has said yes to that alone: one that has come there since is not pressed.
    private func press(_ op: String, _ at: At, _ hand: Hand, _ seen: Seen) async throws(Words) {
        try await hand.front()
        let point = try await point(at)
        let (root, app) = (seen.root, Node(app: seen.id))
        let found = await off { () -> Result<Element?, Words> in
            var refs = Refs("")
            do throws(Words) { return .success(try Outline.control(at: point, in: root, app, mute: true, &refs)) } catch { return .failure(error) }
        }
        guard try found.get() == nil else { throw Words("stale: a control has come there: name the place again") }
        try await hand.press(op, at: point)
    }

    func press(_ ask: KeysAsk, _ hand: Hand, _ seen: Seen) async throws(Words) -> Int {
        let (chords, id) = (try ask.chords(), seen.id)
        try await hand.front()
        let focus = await off { try? Field.focus(in: id) }
        if let focus, await off({ Own.isIn(focus) }) { throw Own.words }
        let isSecret = await off { focus.flatMap { Facts($0) }?.isSecret == true }
        if isSecret, chords.contains(where: \.types) { throw Words("it holds a secret: the person types that themself") }
        let (wait, end) = (Duration.milliseconds(min(2000, max(0, ask.delay ?? 60))), ContinuousClock.now + KeysAsk.time)
        let (isSettings, window) = (seen.app.bundleIdentifier == Self.settings, seen.root)
        var pressed = 0
        // The person may leave while they are pressed, and no more of them is then.
        for chord in chords where .now < end && self.seen?.turn == seen.turn {
            // The keys before may have led to such a page, or to the switch on it.
            if isSettings, chord.sets, await off({ Theirs.isOpen(in: window) }) { throw Theirs.words }
            chord.press(in: id)
            pressed += 1
            if pressed < chords.count { try? await Task.sleep(for: wait) }
        }
        return pressed
    }

    func hand(_ seen: Seen, quiet: Bool) -> Hand {
        let behind: @MainActor @Sendable () async -> Bool = { if quiet { await !seen.isInFront() } else { false } }
        let front = { @MainActor @Sendable [weak self] (keys: Bool) async throws(Words) in
            guard let self, self.seen?.turn == seen.turn else { throw .closed }
            if await behind() {
                throw Words("the person is in another window, and this can only be done with \(seen.app.localizedName ?? "the app") in front: do what can be done without it, then stop and say what is left")
            }
            try await self.comes(seen.app, keys: keys)
        }
        return Hand(app: seen.id, clipboard: clipboard, behind: behind, front: { () async throws(Words) in try await front(true) },
                    inSight: { () async throws(Words) in try await front(false) }, rests: { [weak self] in await self?.ear(of: seen.id).settled(.taken) })
    }
}
