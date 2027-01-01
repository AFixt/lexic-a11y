// What the editing area says about itself, with the real editor.
import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

describe('editing area', () => {
  // The default of aria-multiline is false: a field where Enter submits (#375).
  it('says that it has several lines', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <Editor onContentChange={() => {}} />
      </I18nextProvider>,
    );

    expect(screen.getByRole('textbox', { name: 'Editor content' })).toHaveAttribute(
      'aria-multiline',
      'true',
    );
  });
});
