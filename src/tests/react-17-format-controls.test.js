// React 17, which the package accepts, has no useId: the format controls must
// work without it (#269). CI runs React 18 and 19 only.
describe('format controls on a React without useId', () => {
  it('render in the editor', () => {
    jest.isolateModules(() => {
      jest.doMock('react', () => ({ ...jest.requireActual('react'), useId: undefined }));
      const React = require('react');
      // The pure entry does not register its clean-up hook inside a test.
      const { render, screen, cleanup } = require('@testing-library/react/pure');
      const { I18nextProvider } = require('react-i18next');
      const Editor = require('../components/Editor').default;
      const i18n = require('../utils/i18n').default;

      render(
        React.createElement(
          I18nextProvider,
          { i18n },
          React.createElement(Editor, {
            onContentChange: () => {},
            allowedFormats: ['textColor', 'align', 'indent'],
          }),
        ),
      );

      const alignment = screen.getByRole('combobox', { name: 'Alignment' });
      const hint = document.getElementById(alignment.getAttribute('aria-describedby'));
      expect(hint).not.toBeNull();
      cleanup();
    });
  });
});
