// word-lists.js
// Desktop Word writes no <ul> or <ol>: each item is a paragraph whose style names
// its list and level, with the mark typed in a <span>. Make lists of them before
// the styles are stripped (#336).

const ITEM = /mso-list:\s*l\d+\s+level(\d+)/i;
const MARK = /mso-list:\s*ignore/i;
// "1.", "a)", "(iv)", "2.1" and "Step 1:". A bullet ("·", "§", "o") has none of these.
const NUMBER = /\d|[a-z][.)]$/i;

// The list level of a paragraph, or 0 when it is no list item.
const levelOf = (element) =>
  element?.tagName === 'P' ? Number(ITEM.exec(element.getAttribute('style'))?.[1] ?? 0) : 0;

// Takes the typed mark out of the item, and says what it shows: the kind of list,
// and the number, or 0 for a letter or a bullet.
function takeMark(item) {
  const mark = [...item.querySelectorAll('span[style]')].find((span) =>
    MARK.test(span.getAttribute('style')),
  );
  const typed = mark?.textContent.trim() ?? '';
  mark?.remove();
  return {
    tag: NUMBER.test(typed) ? 'ol' : 'ul',
    number: Number(/(\d+)\D*$/.exec(typed)?.[1] ?? 0),
  };
}

// Moves the run of items that starts at `first` into lists, nested by level.
function buildList(doc, first) {
  const place = doc.createTextNode('');
  first.before(place);
  const lists = doc.createDocumentFragment();
  const open = []; // { level, list, next }, outermost first

  let item = first;
  while (levelOf(item)) {
    const following = item.nextElementSibling;
    const level = levelOf(item);
    const { tag, number } = takeMark(item);
    while (open.length > 1 && open.at(-1).level > level) open.pop();

    // Another kind of mark, or a number that does not come next: another list.
    const last = open.at(-1);
    const goesOn = last?.list.localName === tag && (!number || number === last.next);
    if (last?.level >= level && !goesOn) open.pop();
    if (!open.length || open.at(-1).level < level) {
      const list = doc.createElement(tag);
      if (number > 1) list.setAttribute('start', number);
      (open.at(-1)?.list.lastElementChild ?? lists).append(list);
      open.push({ list, next: number || 1 });
    }
    const current = open.at(-1);
    current.level = level;
    current.next += 1;

    const li = doc.createElement('li');
    li.append(...item.childNodes);
    current.list.append(li);
    item.remove();
    item = following;
  }

  place.replaceWith(lists);
}

export function listsFromWord(doc) {
  for (const paragraph of doc.body.querySelectorAll('p[style]')) {
    if (paragraph.isConnected && levelOf(paragraph)) buildList(doc, paragraph);
  }
}
