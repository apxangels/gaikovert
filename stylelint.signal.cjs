const path = require('node:path');

const token = 'var\\(--[a-z0-9-]+\\)';
const globalKeywords = 'inherit|initial|unset|revert|revert-layer';

function disallowOtherValues(valuePattern) {
  return '/^(?!(' + valuePattern + ')$)/';
}

const spacingPart = '(?:var\\(--(?:space-[0-9]+|grid-gap|card-padding|control-padding|section-space)\\)|0|auto)';
const radiusPart = '(?:var\\(--radius-[a-z0-9-]+\\)|0)';

module.exports = {
  referenceFiles: [path.join(__dirname, 'design-system/signal-strict-tokens.css')],
  rules: {
    // no-unknown-custom-properties requires a plugin for referenceFiles support;
    // tokens are defined in design-system/signal-strict-tokens.css (linked in HTML).
    'no-unknown-custom-properties': null,
    'color-no-hex': true,
    'color-named': 'never',
    'property-disallowed-list': ['font'],
    'function-disallowed-list': [
      'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lch', 'oklch', 'lab', 'oklab',
      'color', 'color-mix', '/(?:linear|radial|conic)-gradient$/',
    ],
    'declaration-property-value-disallowed-list': {
      '/.*/': ['/var\\(--color-/'],
      '/^(?:color|background-color|accent-color|caret-color|fill|stroke|outline-color|text-decoration-color|border(?:-[a-z]+)*-color)$/': [
        disallowOtherValues(token + '|none|transparent|currentcolor|currentColor|' + globalKeywords),
      ],
      '/^(?:font-family|font-size|font-weight|line-height|letter-spacing)$/': [
        disallowOtherValues(token + '|normal|' + globalKeywords),
      ],
      '/^(?:gap|row-gap|column-gap|padding(?:-[a-z]+)*|margin(?:-[a-z]+)*)$/': [
        disallowOtherValues(spacingPart + '(?:\\s+' + spacingPart + '){0,3}|' + globalKeywords),
      ],
      '/^border(?:-[a-z]+)*-radius$/': [
        disallowOtherValues(radiusPart + '(?:\\s+' + radiusPart + '){0,3}|' + globalKeywords),
      ],
      '/^(?:box-shadow|text-shadow)$/': [
        disallowOtherValues('var\\(--shadow-[a-z0-9-]+\\)|none|' + globalKeywords),
      ],
    },
  },
};
