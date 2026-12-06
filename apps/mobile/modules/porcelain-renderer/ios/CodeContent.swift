import SwiftUI

struct CodeContent: View {
  @Bindable var model: CodeState
  let choose: (CodeLine, Bool) -> Void
  let expand: (String) -> Void
  let reading: (Int) -> Void
  let copy: (String) -> Void
  let fit: (CGFloat) -> Void
  @State private var topLine: String?
  @State private var restored = false
  @Environment(\.fontResolutionContext) private var fontContext
  @ScaledMetric(relativeTo: .body) private var textScale: CGFloat = 1
  private var codeSize: CGFloat { model.tokens.codeSize * textScale }
  private var codeFont: Font { .custom("GeistMono-Regular", fixedSize: codeSize) }
  private var captionFont: Font { .system(size: model.tokens.captionSize * textScale) }
  var body: some View {
    if model.fit { fitted } else { scrolling }
  }
  // Context lines in a diff keep an empty marker slot so their code lines up with the +/− rows.
  private var marked: Bool { model.lines.contains { $0.kind == "added" || $0.kind == "removed" } }
  private var gutterWidth: CGFloat {
    textWidth(AttributedString(String(repeating: "0", count: model.gutterDigits)), fallbackFont: codeFont) + model.tokens.inset
  }
  // A page of diffs scrolls vertically itself, so a fitted surface draws every row and reports its height to its layout node.
  @ViewBuilder private var fitted: some View {
    let gutterWidth = self.gutterWidth
    let marked = self.marked
    let width = model.viewportWidth
    if width > 0 {
      let contentWidth = model.wrap ? width : model.lines.reduce(width) { width, line in
        max(width, rowWidth(line, gutterWidth: gutterWidth, marked: marked))
      }
      let rows = VStack(alignment: .leading, spacing: 0) {
        ForEach(model.lines) { line in lineView(line, gutterWidth: gutterWidth, marked: marked) }
      }
      .frame(width: contentWidth, alignment: .leading)
      .padding(.vertical, model.tokens.spacing)
      .fixedSize(horizontal: false, vertical: true)
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { fit($0) }
      Group {
        if model.wrap {
          rows
        } else {
          ScrollView(.horizontal) { rows }.scrollBounceBehavior(.basedOnSize, axes: .horizontal)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .clipped()
      .background(model.background)
    }
  }
  @ViewBuilder private var scrolling: some View {
    let gutterWidth = self.gutterWidth
    let marked = self.marked
    GeometryReader { viewport in
      // A lazy stack takes its ideal width from its first row, which can be much shorter than a later code line.
      let contentWidth = model.wrap ? viewport.size.width : model.lines.reduce(viewport.size.width) { width, line in
        max(width, rowWidth(line, gutterWidth: gutterWidth, marked: marked))
      }
      ScrollView(model.wrap ? [.vertical] : [.vertical, .horizontal]) {
        LazyVStack(alignment: .leading, spacing: 0) {
          ForEach(model.lines) { line in lineView(line, gutterWidth: gutterWidth, marked: marked) }
        }
        .scrollTargetLayout(isEnabled: model.initialLine != nil)
        .frame(width: contentWidth, alignment: .leading)
        .padding(.vertical, model.tokens.spacing)
      }
      .scrollPosition(id: $topLine, anchor: .topLeading)
      .onChange(of: model.initialLine, initial: true) { restore() }
      .onChange(of: model.lines.isEmpty, initial: true) { restore() }
      .onChange(of: topLine) { _, value in
        if restored, let value, let index = model.lines.firstIndex(where: { $0.id == value }) { reading(index + 1) }
      }
    }
    .background(model.background)
  }
  @ViewBuilder private func lineView(_ line: CodeLine, gutterWidth: CGFloat, marked: Bool) -> some View {
    if line.kind == "gap" {
      Button(line.text) { expand(line.id) }
        .font(captionFont).foregroundStyle(model.muted).padding(model.tokens.blockPadding)
        .buttonStyle(.glass)
    } else {
      row(line, gutterWidth: gutterWidth, marked: marked)
    }
  }
  private func restore() {
    guard !restored, !model.lines.isEmpty, let line = model.initialLine else { return }
    topLine = model.lines[min(max(line, 1), model.lines.count) - 1].id
    restored = true
  }
  private func textWidth(_ text: AttributedString, fallbackFont: Font) -> CGFloat {
    let measured = NSMutableAttributedString(string: "")
    for run in text.runs {
      let font = (run.font ?? fallbackFont).resolve(in: fontContext).ctFont
      measured.append(NSAttributedString(string: String(text[run.range].characters), attributes: [.font: font as UIFont]))
    }
    return ceil(measured.size().width)
  }
  private func rowWidth(_ line: CodeLine, gutterWidth: CGFloat, marked: Bool) -> CGFloat {
    if line.kind == "gap" {
      return textWidth(AttributedString(line.text), fallbackFont: captionFont) + 2 * model.tokens.blockPadding
    }
    let gutters = model.lineNumbers ? (line.oldLine != nil || line.kind == "added" || line.kind == "removed" ? 2 : 1) : 0
    let gaps = gutters + (marked ? 1 : 0)
    return textWidth(highlight(line), fallbackFont: codeFont)
      + CGFloat(gutters) * gutterWidth
      + (marked ? codeSize : 0)
      + CGFloat(gaps) * model.tokens.spacing
      + 2 * model.tokens.spacing
  }
  func row(_ line: CodeLine, gutterWidth: CGFloat, marked: Bool) -> some View {
    let location = model.location(line)
    let side = location?.side
    let number = location?.line
    let selected: Bool = {
      guard let selection = model.selection, let selectedLocation = line.location(preferredSide: selection.side), selectedLocation.side == selection.side else { return false }
      return (selection.startLine...selection.endLine).contains(selectedLocation.line)
    }()
    return HStack(alignment: .top, spacing: model.tokens.spacing) {
      if model.lineNumbers {
        if line.oldLine != nil || line.kind == "added" || line.kind == "removed" {
          Text(line.oldLine.map(String.init) ?? " ").frame(width: gutterWidth, alignment: .leading)
        }
        Text(line.newLine.map(String.init) ?? " ").frame(width: gutterWidth, alignment: .leading)
      }
      if marked {
        Text(line.kind == "added" ? "+" : line.kind == "removed" ? "−" : " ").frame(width: codeSize)
      }
      Text(highlight(line)).foregroundStyle(model.foreground)
        .fixedSize(horizontal: !model.wrap, vertical: true)
        .frame(maxWidth: model.wrap ? .infinity : nil, alignment: .leading)
    }
    .font(codeFont)
    .foregroundStyle(model.muted)
    .padding(.horizontal, model.tokens.spacing).padding(.vertical, model.tokens.inset)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(selected ? Color.accentColor.opacity(0.18) : line.kind == "added" ? Color.green.opacity(0.1) : line.kind == "removed" ? Color.red.opacity(0.1) : .clear)
    .contentShape(Rectangle())
    .onTapGesture { select(line, reset: false) }
    .accessibilityElement(children: .combine)
    .accessibilityLabel("\(line.kind ?? "code") \(side ?? "file") line \(number ?? 0): \(line.text)")
    .accessibilityAction(named: "Select for review") { select(line, reset: true) }
    .accessibilityAction(named: "Extend review selection") { select(line, reset: false) }
    .contextMenu {
      Button("Copy line") { copy(line.text) }
      if model.selectable, number != nil {
        Button("Select for review") { select(line, reset: true) }
        Button("Extend review selection") { select(line, reset: false) }
      }
    }
  }
  func select(_ line: CodeLine, reset: Bool) {
    choose(line, reset)
  }
  func highlight(_ line: CodeLine) -> AttributedString {
    guard let tokens = line.tokens else { return AttributedString(line.text.isEmpty ? " " : line.text) }
    var result = AttributedString()
    for token in tokens {
      var part = AttributedString(token.text)
      part.foregroundColor = model.foreground
      if let color = token.color { part.foregroundColor = Color(red: Double((color >> 16) & 255) / 255, green: Double((color >> 8) & 255) / 255, blue: Double(color & 255) / 255) }
      if let style = token.fontStyle {
        var font = codeFont
        if style & 1 != 0 { font = font.italic() }
        if style & 2 != 0 { font = font.bold() }
        part.font = font
        if style & 4 != 0 { part.underlineStyle = .single }
      }
      if token.changed == true { part.backgroundColor = line.kind == "removed" ? .red.opacity(0.2) : .green.opacity(0.2) }
      result += part
    }
    return result
  }
}
