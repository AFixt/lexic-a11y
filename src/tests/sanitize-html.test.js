import { sanitizePastedHtml } from '../utils/sanitize-html';

describe('sanitizePastedHtml', () => {
  it('keeps supported semantic markup', () => {
    const html =
      '<h2>Title</h2><p>Body <strong>bold</strong> <em>italic</em></p><ul><li>One</li></ul>';
    expect(sanitizePastedHtml(html)).toBe(html);
  });

  it('strips inline styles, classes, and ids', () => {
    const html = '<p style="color: red" class="MsoNormal" id="x">Hello</p>';
    expect(sanitizePastedHtml(html)).toBe('<p>Hello</p>');
  });

  it('strips event handler attributes', () => {
    const html = '<p onclick="alert(1)">Hello</p>';
    expect(sanitizePastedHtml(html)).toBe('<p>Hello</p>');
  });

  it('removes script and style elements entirely', () => {
    const html = '<p>Safe</p><script>alert(1)</script><style>p{color:red}</style>';
    expect(sanitizePastedHtml(html)).toBe('<p>Safe</p>');
  });

  // The editor supports rules, so a pasted one must arrive (#281).
  it('keeps horizontal rules, without their attributes', () => {
    const html = '<p>One</p><hr class="x" style="color: red"><p>Two</p>';
    expect(sanitizePastedHtml(html)).toBe('<p>One</p><hr><p>Two</p>');
  });

  it('removes images and embeds', () => {
    const html = '<p>Text</p><img src="x.png" alt="x"><iframe src="https://evil.example"></iframe>';
    expect(sanitizePastedHtml(html)).toBe('<p>Text</p>');
  });

  it('handles Word-style markup (mso classes, o:p tags, font spans)', () => {
    const html =
      '<p class="MsoNormal" style="mso-margin-top-alt:auto"><span style="font-family:Calibri">Word text</span><o:p></o:p></p>';
    expect(sanitizePastedHtml(html)).toBe('<p>Word text</p>');
  });

  it('handles Google Docs-style markup (b wrapper with id, styled spans)', () => {
    const html =
      '<b id="docs-internal-guid-123" style="font-weight:normal"><p dir="ltr"><span style="font-size:11pt">Docs text</span></p></b>';
    // The wrapper says it is not bold, so it does not make the paste bold (#335).
    expect(sanitizePastedHtml(html)).toBe('<p>Docs text</p>');
  });

  it('puts the words a span styles into the matching tags', () => {
    const span = (style, text) => `<span style="${style}">${text}</span>`;
    const html = `<p>${span('font-weight:700', 'b')}${span('font-style:italic', 'i')}${span(
      'text-decoration:underline',
      'u',
    )}${span('text-decoration:line-through', 's')}${span('font-weight:400', 'n')}</p>`;
    expect(sanitizePastedHtml(html)).toBe('<p><b>b</b><i>i</i><u>u</u><s>s</s>n</p>');
  });

  // In code such a style is the highlighting of the page it comes from (#335).
  it('adds no format tags inside a code block', () => {
    const html = '<pre><span style="font-weight:bold;font-style:italic">const</span> a</pre>';
    expect(sanitizePastedHtml(html)).toBe('<pre>const a</pre>');
  });

  it('adds no underline to a styled span in a link', () => {
    const html =
      '<a href="https://example.com"><span style="text-decoration:underline">link</span></a>';
    expect(sanitizePastedHtml(html)).toBe('<a href="https://example.com">link</a>');
  });

  it('converts generic block containers to paragraphs', () => {
    const html = '<div>Block one</div><section>Block two</section>';
    expect(sanitizePastedHtml(html)).toBe('<p>Block one</p><p>Block two</p>');
  });

  it('keeps safe link hrefs and strips other link attributes', () => {
    const html =
      '<a href="https://example.com" target="_blank" rel="noopener" style="color:blue" onclick="x()">Link</a>';
    expect(sanitizePastedHtml(html)).toBe('<a href="https://example.com">Link</a>');
  });

  it('drops javascript: links but keeps their text', () => {
    const html = '<a href="javascript:alert(1)">Click me</a>';
    expect(sanitizePastedHtml(html)).toBe('Click me');
  });

  it('drops data: URI links but keeps their text', () => {
    const html = '<a href="data:text/html,<script>alert(1)</script>">Click me</a>';
    expect(sanitizePastedHtml(html)).toBe('Click me');
  });

  it('drops embedded SVG (foreign-content tag case) entirely', () => {
    const html = '<p>before<svg><script>alert(1)</script></svg>after</p>';
    expect(sanitizePastedHtml(html)).toBe('<p>beforeafter</p>');
  });

  it('unwraps unsupported inline elements but keeps their content', () => {
    const html = '<p><font color="red">Old-school</font> <span>span text</span></p>';
    expect(sanitizePastedHtml(html)).toBe('<p>Old-school span text</p>');
  });

  it('removes HTML comments', () => {
    const html = '<p>Keep</p><!--[if mso]>conditional<![endif]-->';
    expect(sanitizePastedHtml(html)).toBe('<p>Keep</p>');
  });

  it('unwraps table fragments while keeping their text', () => {
    const html = '<table><tbody><tr><td>Cell text</td></tr></tbody></table>';
    expect(sanitizePastedHtml(html)).toBe('<p>Cell text</p>');
  });

  it('keeps the words of cells and of a description list apart (#247)', () => {
    const table = '<table><tbody><tr><td>one</td><td>two</td></tr></tbody></table>';
    expect(sanitizePastedHtml(table)).toBe('<p>one</p><p>two</p>');
    expect(sanitizePastedHtml('<dl><dt>Term</dt><dd>Text</dd></dl>')).toBe(
      '<p>Term</p><p>Text</p>',
    );
  });
});

describe('sanitizePastedHtml: a container that holds blocks (#247)', () => {
  it('leaves the paragraph of a table cell as it is', () => {
    const html = '<table><tbody><tr><td><p>a</p></td><td> <p>b</p> </td></tr></tbody></table>';
    expect(sanitizePastedHtml(html).replace(/\s+(?=<)|(?<=>)\s+/g, '')).toBe('<p>a</p><p>b</p>');
  });

  it('adds nothing around blocks in a list item', () => {
    expect(sanitizePastedHtml('<ul><li><div><p>one</p><p>two</p></div></li></ul>')).toBe(
      '<ul><li><p>one</p><p>two</p></li></ul>',
    );
  });

  it('wraps only the text beside a block', () => {
    expect(sanitizePastedHtml('<div>intro<p>para</p>outro</div>')).toBe(
      '<p>intro</p><p>para</p><p>outro</p>',
    );
  });
});

describe('sanitizePastedHtml: code blocks (INV-441)', () => {
  it('keeps a <pre> block and the language its <code> names', () => {
    const html = '<pre class="hl" style="x"><code class="language-c++" id="y">int x;</code></pre>';
    expect(sanitizePastedHtml(html)).toBe(
      '<pre data-highlight-language="c++"><code>int x;</code></pre>',
    );
  });

  it("keeps a <pre>'s own language attribute and its line breaks", () => {
    const html = '<pre data-highlight-language="bash">ls\ncd /</pre>';
    expect(sanitizePastedHtml(html)).toBe('<pre data-highlight-language="bash">ls\ncd /</pre>');
  });

  it('drops a language that is not a language name, keeping the block', () => {
    const html = '<pre data-highlight-language="x&quot; onload=&quot;y">a</pre>';
    expect(sanitizePastedHtml(html)).toBe('<pre>a</pre>');
  });
});

// Review of #190: a multi-line <code> becomes a Lexical code block, so outside
// a <pre> it would split its paragraph. Only single-line inline code is kept.
describe('sanitizePastedHtml: inline code', () => {
  it('keeps single-line inline code', () => {
    expect(sanitizePastedHtml('<p>Use <code class="x">foo()</code> now</p>')).toBe(
      '<p>Use <code>foo()</code> now</p>',
    );
  });

  it('unwraps inline code that holds a newline', () => {
    expect(sanitizePastedHtml('<p>Run <code>npm\ninstall</code> now</p>')).toBe(
      '<p>Run npm\ninstall now</p>',
    );
  });

  it('unwraps inline code that holds a <br>', () => {
    expect(sanitizePastedHtml('<div>Run <code>a<br>b</code> now</div>')).toBe(
      '<p>Run a<br>b now</p>',
    );
  });

  it('keeps a multi-line <pre> block, unwrapping its <code> after reading the language', () => {
    expect(sanitizePastedHtml('<pre><code class="language-js">a\nb</code></pre>')).toBe(
      '<pre data-highlight-language="js">a\nb</pre>',
    );
  });
});
