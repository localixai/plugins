// What is worked out of a question and an answer without an app: what is cut and where, keys by their names, a menu's keys, an
// option by its words. And that nothing is asked of a window nobody has looked at.
import AppKit
import Carbon.HIToolbox
import Testing
@testable import ComputerUse

struct AskTests {
    @Test func aTextIsCutAtNoHalfOfALetter() {
        #expect("abc".first(3) == "abc" && "abcd".first(3) == "abc" && "abcd".last(3) == "bcd")
        // Two units each.
        #expect("a👍b".first(2) == "a" && "a👍b".last(2) == "b" && "a👍b".first(3) == "a👍")
        #expect("a👍".first(0) == "" && "👍".last(0) == "")
    }

    @Test func theNearestWordsStay() {
        let around = Around(String(repeating: "b", count: 900) + "near", "near" + String(repeating: "a", count: 900), most: 300)
        #expect(around.before.count == 200 && around.before.hasSuffix("near"))
        #expect(around.after.count == 100 && around.after.hasPrefix("near"))
        #expect(around.page.count == Around.head && around.total == 1808)
    }

    @Test func whatOneSideLeavesIsTheOthers() {
        let before = Around(String(repeating: "b", count: 900), "after", most: 300)
        #expect(before.before.count == 295 && before.after == "after")
        let after = Around("before", String(repeating: "a", count: 900), most: 300)
        #expect(after.before == "before" && after.after.count == 294 && after.page.isEmpty)
    }

    @Test func aLongFieldIsToldRoundWhatIsMeantInIt() {
        let text = String(repeating: "line\n", count: 1000) + "here\n" + "end"
        let meant = Field.meant(of: text as NSString, NSRange(location: 5002, length: 0))
        #expect(Around.beside(meant, in: text).after == "end")
        #expect(Around.beside(NSRange(location: 0, length: 9), in: "short") == ("", ""))
    }

    @Test func keysGoByTheirNames() {
        #expect(Chord("Return")?.code == CGKeyCode(kVK_Return) && Chord("Enter") == Chord("Return"))
        #expect(Chord("Ctrl+A")?.held == .maskControl && Chord("Ctrl+A")?.text == nil && Chord("Ctrl+A")?.types == false)
        #expect(Chord("Meta+S") == Chord("cmd+s") && Chord("Meta+S")?.code == CGKeyCode(kVK_ANSI_S))
        #expect(Chord("Meta+Shift+ArrowUp")?.held == [.maskCommand, .maskShift])
        #expect(Chord("a")?.text == "a" && Chord("A")?.text == "A" && Chord("Shift+a")?.text == "A")
        // The keyboard says what stands over a number.
        #expect(Chord("Shift+1")?.text == nil && Chord("Shift+1")?.types == true)
        #expect(Chord("ж")?.text == "ж" && Chord(" ")?.text == " " && Chord("+")?.text == "+")
        #expect(Chord("Meta++") == Chord("Meta+Shift+="))
        for none in ["", "Foo", "Hyper+A", "Meta+ж", "Ctrl+"] { #expect(Chord(none) == nil, "\(none)") }
    }

    @Test func oneKeyThatIsNoneIsSaidBeforeAnyIsPressed() throws {
        #expect(throws: Words("there is no key \"Foo\"")) { try KeysAsk(keys: ["a", "Foo"]).chords() }
        #expect(try KeysAsk(keys: Array(repeating: "a", count: 600)).chords().count == KeysAsk.most)
    }

    @Test func aCommandsKeysAreAsItsMenuHasThem() {
        #expect(Commands.keys("e", code: nil, held: 1) == "⇧⌘E")
        #expect(Commands.keys("H", code: nil, held: 2 | 4) == "⌃⌥⌘H")
        #expect(Commands.keys("\u{1c}", code: kVK_LeftArrow, held: 0) == "⌘←")
        #expect(Commands.keys("", code: kVK_F5, held: 8) == "F5")
        #expect(Commands.keys(nil, code: nil, held: 0) == "" && Commands.keys("\u{f700}", code: nil, held: 0) == "")
        #expect(Commands.same("Save As...", "save as…") && !Commands.same("Save", "Save As…"))
    }

    @Test func anOptionGoesByItsWords() {
        let all = ["Daily", "Daily report", "Weekly report", "weekly"]
        #expect(Hand.found("Daily", in: all) == 0 && Hand.found("daily REPORT", in: all) == 1)
        #expect(Hand.found("Weekly rep", in: all) == 2 && Hand.found("report", in: all) == nil && Hand.found(" ", in: all) == nil)
    }

    @Test func whatIsSetIsRead() throws {
        #expect(Hand.on("true") == true && Hand.on("Off") == false && Hand.on("maybe") == nil)
        #expect(Hand.same("one\n\ntwo\u{a0}\n", "one\ntwo") && !Hand.same("one", "two"))
        let date = try #require(Hand.date("2026-12-31T18:30"))
        #expect(Calendar.current.component(.minute, from: date) == 30)
        #expect(Hand.date("tomorrow") == nil)
    }

    /// The end of a line would run it.
    @Test func aTerminalIsGivenOneLine() {
        #expect("ls -la\n".command == "ls -la" && "ls\nrm x".command == nil)
    }

    @Test func aPaneStandsByItsScreens() {
        let stand = Stand(moved: true, above: 850, whole: 5000, shown: 1000)
        #expect(stand.at == 0.9 && stand.of == 5)
        #expect(Stand(moved: false, above: -3, whole: 10, shown: 1000) == Stand(moved: false, above: 0, whole: 1000, shown: 1000))
    }

    @MainActor @Test func aWindowNobodyLookedAtIsNotAsked() async {
        let front = Front(clipboard: Paste(on: .withUniqueName(), press: { _ in }, touches: { 0 }))
        let asked = [
            ("around", "{}"), ("around", #"{"waits":"Saved","within":5000}"#), ("outline", #"{"place":"system"}"#),
            ("outline", #"{"at":{"x":1,"y":1,"width":2,"height":2}}"#), ("act", "{}"), ("keys", "{}"), ("press-command", "{}"), ("chosen", "{}"),
            ("where", "{}"),
        ]
        for (what, args) in asked {
            let came = await withCheckedContinuation { told in front.ask(what, Data(args.utf8)) { told.resume(returning: $0) } }
            #expect(came == .failure(.closed))
        }
    }

    /// Nothing is opened by it.
    @MainActor @Test func anAppWithNoNameIsNotOpened() async {
        let front = Front(clipboard: Paste(on: .withUniqueName(), press: { _ in }, touches: { 0 }))
        let came = await withCheckedContinuation { told in front.ask("go", Data(#"{"quiet":true}"#.utf8)) { told.resume(returning: $0) } }
        #expect(came == .failure(Words("the question is not as it is asked: it has no `app`")))
    }
}
