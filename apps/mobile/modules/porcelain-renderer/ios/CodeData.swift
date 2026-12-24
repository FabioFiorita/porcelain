import Foundation

struct CodeToken: Decodable {
  var text: String
  var color: UInt32?
  var fontStyle: Int?
  var changed: Bool?
}
struct CodeLine: Decodable, Identifiable {
  var id: String
  var text: String
  var oldLine: Int?
  var newLine: Int?
  var kind: String?
  var tokens: [CodeToken]?

  static func decode(_ value: String) -> [CodeLine] {
    (try? JSONDecoder().decode([CodeLine].self, from: Data(value.utf8))) ?? []
  }
  func location(preferredSide: String? = nil) -> CodeLocation? {
    if kind == "gap" { return nil }
    if kind == "removed" { return oldLine.map { CodeLocation(side: "deletions", line: $0) } }
    if kind == "added" { return newLine.map { CodeLocation(side: "additions", line: $0) } }
    if let oldLine {
      if preferredSide == "deletions" || newLine == nil { return CodeLocation(side: "deletions", line: oldLine) }
      return newLine.map { CodeLocation(side: "additions", line: $0) }
    }
    return newLine.map { CodeLocation(side: nil, line: $0) }
  }
}
// Measuring a line is expensive, so only the lines that can be the widest reach the layout.
extension CodeLine {
  private static let estimatedCandidates = 16

  // Plain characters all share one width, so the longest plain line is the widest. Tabs and wide characters only allow an estimate.
  static func widestCandidates(_ lines: [CodeLine]) -> [CodeLine] {
    var plain: (line: CodeLine, columns: Int)?
    var gap: (line: CodeLine, columns: Int)?
    var estimated: [(line: CodeLine, columns: Int)] = []
    for line in lines {
      let gutter = line.oldLine != nil || line.kind == "added" || line.kind == "removed" ? 8 : 0
      if line.kind == "gap" {
        let columns = line.text.utf8.count
        if columns > gap?.columns ?? -1 { gap = (line, columns) }
      } else if line.text.utf8.allSatisfy({ $0 < 128 && $0 != 9 }) {
        let columns = line.text.utf8.count + gutter
        if columns > plain?.columns ?? -1 { plain = (line, columns) }
      } else {
        estimated.append((line, line.text.unicodeScalars.reduce(gutter) { $0 + estimatedColumns($1) }))
      }
    }
    let widest = estimated.sorted { $0.columns > $1.columns }.prefix(estimatedCandidates)
    return [plain?.line, gap?.line].compactMap { $0 } + widest.map(\.line)
  }

  private static func estimatedColumns(_ scalar: Unicode.Scalar) -> Int {
    if scalar == "\t" { return 4 }
    if scalar.properties.isEmojiPresentation { return 2 }
    switch scalar.value {
    case 0x1100...0x115F, 0x2E80...0xA4CF, 0xAC00...0xD7A3, 0xF900...0xFAFF, 0xFE30...0xFE6F, 0xFF00...0xFF60, 0xFFE0...0xFFE6, 0x20000...0x3FFFD: return 2
    default: return 1
    }
  }
}
struct ReviewSelection: Decodable, Equatable {
  var side: String?
  var startLine: Int
  var endLine: Int

  static func decode(_ value: String) -> ReviewSelection? {
    value.isEmpty ? nil : try? JSONDecoder().decode(ReviewSelection.self, from: Data(value.utf8))
  }
}
struct CodeLocation {
  let side: String?
  let line: Int
}
