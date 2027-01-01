// React 16 and 17, which the package accepts, have no useId (#269). CI runs React
// 18 and 19 only.
function withoutUseId(run) {
  jest.isolateModules(() => {
    jest.doMock('react', () => ({ ...jest.requireActual('react'), useId: undefined }));
    const React = require('react');
    const { I18nextProvider } = require('react-i18next');
    const Editor = require('../components/Editor').default;
    const i18n = require('../utils/i18n').default;
    const editor = React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(Editor, {
        onContentChange: () => {},
        allowedFormats: ['textColor', 'align', 'indent'],
      }),
    );
    run(editor);
  });
}

describe('format controls on a React without useId', () => {
  it('render, with the hint tied to its controls once mounted', () => {
    withoutUseId((editor) => {
      // The pure entry does not register its clean-up hook inside a test.
      const { render, screen, cleanup } = require('@testing-library/react/pure');
      render(editor);

      const alignment = screen.getByRole('combobox', { name: 'Alignment' });
      const hint = document.getElementById(alignment.getAttribute('aria-describedby'));
      expect(hint).not.toBeNull();
      cleanup();
    });
  });

  it('render the same on every pass of a server', () => {
    withoutUseId((editor) => {
      const { renderToString } = require('react-dom/server.node');
      const first = renderToString(editor);

      expect(first).toContain('format-controls');
      expect(renderToString(editor)).toBe(first);
    });
  });
});
