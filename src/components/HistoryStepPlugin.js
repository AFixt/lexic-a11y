// HistoryStepPlugin.js — @lexical/history 0.12.6 joins a change to the step
// before when it touched one text that stayed the same, as Enter in front of a
// link does, or removing a table beside one. Undo then kept the change, or took
// typed text with it (#418).
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey, $isElementNode, $isLineBreakNode, $isTextNode } from 'lexical';
import { useEffect } from 'react';

// The blocks, links, images and rules in a node
function $blocksIn(key) {
  const node = $getNodeByKey(key);
  if (!$isElementNode(node)) return '';
  return node
    .getChildren()
    .filter((child) => !$isTextNode(child) && !$isLineBreakNode(child))
    .map((child) => child.getKey())
    .join();
}

// Gives a change of the blocks an undo step of its own. Mount it before the
// HistoryPlugin: its listener must run first, and change what that one reads.
export function HistoryStepPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(
    () =>
      editor.registerUpdateListener((update) => {
        const { dirtyElements, dirtyLeaves, editorState, prevEditorState, tags } = update;
        // Undo itself, and what loads content, make no step.
        if (['historic', 'history-merge', 'collaboration'].some((tag) => tags.has(tag))) return;
        const keys = [...dirtyElements.keys()];
        const blocks = (state) => state.read(() => keys.map($blocksIn).join(';'));
        if (blocks(editorState) === blocks(prevEditorState)) return;
        // Not joined for coming soon after the change before,
        tags.add('history-push');
        // nor for touching one leaf alone: a second key, of no node, ends that.
        dirtyLeaves.add('history-step');
      }),
    [editor],
  );

  return null;
}
