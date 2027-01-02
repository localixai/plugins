// What of a text is replaced, and where: by UTF-16 units, as the system counts.
import Foundation

/// The least of a text that has to be replaced, by whole words: the look of the rest stays as it was,
/// and no lone space is pasted, which a page would not keep.
struct Change {
    let old: String
    let new: String
    let range: NSRange

    init?(from old: String, to new: String) {
        guard old != new else { return nil }
        let (from, to) = (Array(old), Array(new))
        var head = Self.words(alike: from[...], to[...])
        var tail = Self.words(alike: from[head...].reversed()[...], to[head...].reversed()[...])
        // Nothing is not pasted: what only goes away takes a neighbour with it.
        if head + tail == to.count {
            if head > 0 { head -= 1 } else if tail > 0 { tail -= 1 }
        }
        self.old = String(from[head ..< from.count - tail])
        self.new = String(to[head ..< to.count - tail])
        range = NSRange(location: String(from[..<head]).utf16.count, length: self.old.utf16.count)
    }

    /// How many letters two texts begin alike with, up to the last space among them.
    private static func words(alike one: ArraySlice<Character>, _ other: ArraySlice<Character>) -> Int {
        let alike = zip(one, other).prefix { $0 == $1 }.map(\.0)
        return (alike.lastIndex(where: \.isWhitespace) ?? -1) + 1
    }

    private init(_ change: Change, at: Int) {
        (old, new, range) = (change.old, change.new, change.range.moved(by: at))
    }

    /// The change of each word by itself, in their order, where most of the words stay; another text altogether is one.
    static func each(from old: String, to new: String) -> [Change] {
        let (was, now) = (pieces(of: old), pieces(of: new))
        let steps = now.difference(from: was)
        let (gone, come) = (Set(steps.removals.map(\.at)), Set(steps.insertions.map(\.at)))
        guard (was.count - gone.count) * 2 >= was.count else { return Change(from: old, to: new).map { [$0] } ?? [] }
        var (all, at, i, j) = ([Change](), 0, 0, 0)
        while i < was.count || j < now.count {
            // All that went and came between two words that stay.
            let (from, to) = (i, j)
            while gone.contains(i) { i += 1 }
            while come.contains(j) { j += 1 }
            let (went, came) = (was[from ..< i], now[to ..< j])
            // As many went as came: each is put right by itself.
            let runs = went.count == came.count ? zip(went, came).map { ($0, $1) } : [(went.joined(), came.joined())]
            for (typed, put) in runs {
                if let change = Change(from: typed, to: put) { all.append(Change(change, at: at)) }
                at += typed.utf16.count
            }
            if i < was.count { at += was[i].utf16.count }
            (i, j) = (i + 1, j + 1)
        }
        return all
    }

    /// Each word with the space before it; the space after the last by itself.
    private static func pieces(of text: String) -> [String] {
        var (all, word) = ([String](), "")
        for letter in text {
            if letter.isWhitespace, word.last?.isWhitespace == false {
                all.append(word)
                word = ""
            }
            word.append(letter)
        }
        return word.isEmpty ? all : all + [word]
    }

    /// Where a caret is once `old`, where the change stood in the field, is replaced.
    func moved(_ caret: Int, in old: NSRange) -> Int {
        if caret <= old.location { return caret }
        return max(caret, NSMaxRange(old)) + new.utf16.count - old.length
    }
}

private extension CollectionDifference.Change {
    /// Where it is in the words it is of.
    var at: Int {
        switch self {
        case let .insert(offset, _, _), let .remove(offset, _, _): offset
        }
    }
}

extension NSRange {
    func moved(by: Int) -> NSRange {
        NSRange(location: location + by, length: length)
    }
}
