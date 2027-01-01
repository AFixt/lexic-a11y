// word-lists.js
// Desktop Word writes no <ul> or <ol>: each item is a paragraph whose style names
// its list and level, with the mark typed in a <span>. Make lists of them before
// the styles are stripped (#336).

const ITEM = /mso-list:\s*l\d+\s+level(\d+)/i;
const MARK = /mso-list:\s*ignore/i;
// "1.", "a)", "(iv)" and "2.1". A bullet ("·", "§", "o") has none of these.
const NUMBER = /[\da-z][.)]$|^\d+\.\d/i;

// The list level of a paragraph, or 0 when it is no list item.
const levelOf = (element) =>
  element?.tagName === 'P' ? Number(ITEM.exec(element.getAttribute('style'))?.[1] ?? 0) : 0;

// Takes the typed mark out of the item, and says what kind of list it shows.
function takeMark(item) {
  const mark = [...item.querySelectorAll('span[style]')].find((span) =>
    MARK.test(span.getAttribute('style')),
  );
  const typed = mark?.textContent.trim() ?? '';
  mark?.remove();
  return NUMBER.test(typed) ? 'ol' : 'ul';
}

// Moves the run of items that starts at `first` into lists, nested by level.
function buildList(doc, first) {
  const place = doc.createTextNode('');
  first.before(place);
  const lists = doc.createDocumentFragment();
  const open = []; // { level, list }, outermost first
  const inside = () => open.at(-1)?.list.lastElementChild ?? lists;

  let item = first;
  while (levelOf(item)) {
    const next = item.nextElementSibling;
    const level = levelOf(item);
    const tag = takeMark(item);
    while (open.length > 1 && open.at(-1).level > level) open.pop();

    const deeper = open.length > 0 && open.at(-1).level < level;
    if (!deeper && open.at(-1)?.list.localName !== tag) open.pop();
    if (deeper || open.at(-1)?.list.localName !== tag) {
      const list = doc.createElement(tag);
      inside().append(list);
      open.push({ list });
    }
    open.at(-1).level = level;

    const li = doc.createElement('li');
    li.append(...item.childNodes);
    open.at(-1).list.append(li);
    item.remove();
    item = next;
  }

  place.replaceWith(lists);
}

export function listsFromWord(doc) {
  for (const paragraph of doc.body.querySelectorAll('p[style]')) {
    if (paragraph.isConnected && levelOf(paragraph)) buildList(doc, paragraph);
  }
}
