// @ts-check
const eslint = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

// Modular-monolith boundaries. Allowed dependency direction:
//   app (composition root) -> layout, modules, shared, core
//   layout -> shared, core
//   modules/<name> -> shared, core, and other modules only through '@modules/<other>' (its index.ts)
//   shared -> core
//   core -> nothing inside the app
const restrict = (...patterns) => ['error', { patterns }];
const noDeepModuleImports = {
  regex: '^@modules/[^/]+/.+',
  message: "Import another module only through its public API: '@modules/<name>'.",
};
const noRelativeEscape = (folder) => ({
  regex: `^(\\.\\./)+(core|shared|layout|modules|pages)(/|$)`,
  message: `Use the path aliases (@core, @shared, @layout, @modules/*) instead of relative imports out of ${folder}.`,
});

const noSpecImports = {
  selector: '[source.value=/\\.spec(\\.ts)?$/]',
  message:
    "Move what both specs need to a file of its own. When a spec that imports another runs first in the same worker, the imported one fails with 'No test suite found'.",
};
const noTestingImports = {
  selector: '[source.value=/(^|\\/)testing(\\/|$)/]',
  message: 'What helps a test must not get into the app. Only specs and testing helpers import it.',
};
// Typing into an autocomplete with searchIn right before the click is fine: its list opens when the options arrive.
const noOptionClicks = {
  selector:
    "ExpressionStatement[expression.argument.callee.property.name='click']:has(CallExpression[callee.property.name='getByRole'][arguments.0.value='option']):not(ExpressionStatement[expression.argument.callee.name='searchIn'] + ExpressionStatement)",
  message:
    'mat-select ignores a click while its options load, and does not open later. Use choose() from support.ts, or searchIn() for a field to type into.',
};

// Names of what passes: a request that is sent, something that is read, or a form without a change. A new name has to be added here. `disabledInteractive` keeps the focus too.
const PASSING_STATE =
  '/^(is)?(acting|approving|asking|attaching|busy|changing|checking|closing|deleting|downloading|erasing|leaving|loading|making|opening|pristine|reading|readingoffer|rereads|saving|sending|step|submitting|trying|waiting|waits|working)$/i';
const noDisabledWhileWaiting = {
  selector: `Element[name="button"]:not(:has(> TextAttribute[name="disabledInteractive"])):not(:has(> BoundAttribute[name="disabledInteractive"])) > BoundAttribute[name="disabled"]:has(PropertyRead[name=${PASSING_STATE}])`,
  message:
    'A disabled button loses the keyboard focus. Bind what passes to [appWaits] (WaitsDirective of @shared), and that there is nothing to do, such as nothing to save, to its [notNow]. Leave in [disabled] only what lasts.',
};

// What lasts and is no surprise: what the person may not do, and a choice that has the reason in its own text (`why`). Only such a read
// alone, with or without `!`: beside it something else can disable the button too, and nobody learns which of them it is.
const NO_REASON_NEEDED = '/^(canManage|why)$/';
const readAlone = ['', '.expression', '.expression.expression'].flatMap((place, nots) => {
  const isNot = ['', '.expression']
    .slice(0, nots)
    .map((at) => `[value.ast${at}.type="PrefixNot"]`)
    .join('');
  const read = `value.ast${place}`;
  return [
    `${isNot}[${read}.type="PropertyRead"][${read}.name=${NO_REASON_NEEDED}]`,
    `${isNot}[${read}.type="Call"][${read}.receiver.name=${NO_REASON_NEEDED}]`,
  ];
});
const HAS_REASON =
  ':has(> [name="disabledInteractive"]):has(> [name=/^(matTooltip|aria-describedby)$/])';
const noDisabledWithoutReason = {
  selector: `Element[name="button"]:not(${HAS_REASON}) > BoundAttribute[name="disabled"]:not(${readAlone.join(', ')})`,
  message:
    'Nobody learns why this button is disabled, and the keyboard does not reach it. Say why with [notNow] (WaitsDirective of @shared): the key of a text, or "#" and the id of the text beside the button.',
};

// The directive works by its selector, so nothing in a template shows that it is missing.
/** The template of a component with a name in it, or with a field that shows a chosen one. */
const noNameWithoutLang = {
  selector:
    "Decorator > CallExpression > ObjectExpression:has(TemplateElement[value.raw=/<bdi(?![^>]*\\s(dir|lang)=)[\\s>]|<mat-select[\\s>]|\\[matAutocomplete\\]/]):not(:has(Identifier[name='TextLangDirective']))",
  message:
    'A screen reader reads a name here with the voice of the page. Import TextLangDirective (@shared), which marks each <bdi> with its language.',
};
// A pipe that gives one name, and one that gives several, which are marked for `app-sentence`.
const NAME_PIPE =
  '/^(localName|localPair|localText|studentName|personName|guardianName|dxName|dxStudentLine|iepPerson|iepStudentName|iepStudentLine|iepText)$/';
const NAMES_PIPE = '/^(iepNames|iepGoal|iepTerm|iepReportTitle|iepStudentNames)$/';
/** What an interpolation shows, wherever it stands in a template, without what goes into another pipe or a function there. */
const shown = (pipe, place = '') =>
  `BoundText${place}:not(Element:has(> TextAttribute[name="class"][value=/visually-hidden/]) *) Interpolation BindingPipe[name=${pipe}]:not(BindingPipe > .args):not(BindingPipe > .args *):not(Call > .args):not(Call > .args *)`;
const noBareNames = [
  {
    selector: shown(NAME_PIPE, ':not(Element[name="bdi"] *)'),
    message:
      'A name can be in the other language than the page. Put it into a <bdi> of its own, which TextLangDirective marks.',
  },
  {
    selector: shown(NAMES_PIPE),
    message:
      'Each of these names needs a mark of its own. Use <app-sentence [names]="…" />, or [text] for a whole text.',
  },
  {
    selector: `BoundText BindingPipe[name="transloco"] > .args BindingPipe[name=${NAME_PIPE}], BoundText BindingPipe[name="transloco"] > .args BindingPipe[name=${NAMES_PIPE}]`,
    message:
      'A name in a sentence needs a mark of its own. Use <app-sentence key="…" [params]="{ name: … }" />.',
  },
];
const noMenuWithoutFocus = {
  selector:
    "Property[key.name='imports'] > ArrayExpression:has(> Identifier[name=/^MatMenu(Trigger|Module)$/]):not(:has(> Identifier[name='MenuFocusDirective']))",
  message:
    'A menu that is closed at once loses the keyboard focus. Import MenuFocusDirective (@shared) beside MatMenuTrigger.',
};

// What every template keeps to.
const templateRules = [
  {
    selector:
      'Element[name="mat-select"] > BoundAttribute[name=/^aria-label(ledby)?$/][keySpan.details=/^attr\\./]',
    message:
      'mat-select writes these attributes itself, and erases an [attr.] binding. Use [aria-label] or [aria-labelledby].',
  },
  {
    selector:
      'Element[name="input"] > TextAttribute[name="type"][value="date"], Element[name="input"] > BoundAttribute[name="type"] LiteralPrimitive[value="date"]',
    message:
      "A browser's date input follows the language of the browser. Use <app-date-field> (@shared), which follows the school's date format.",
  },
  {
    selector:
      'Element[name="table"]:not(:has(> Element[name="caption"])):not(:has(> TextAttribute[name=/^aria-label(ledby)?$/])):not(:has(> BoundAttribute[name=/^aria-label(ledby)?$/]))',
    message:
      'A screen reader finds a table by its name. Give it a <caption>, or point to the title above it with aria-labelledby.',
  },
  {
    selector:
      'Element[name=/^(input|textarea)$/]:has(> TextAttribute[name="formControlName"][value=/(Ar|En)$/]):not(:has(> TextAttribute[name="lang"])):not(:has(> BoundAttribute[name="lang"]))',
    message:
      'A screen reader reads this field with the voice of the page. Say its language: lang="ar" or lang="en".',
  },
  ...noBareNames,
  noDisabledWhileWaiting,
];

module.exports = defineConfig([
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
    },
  },
  {
    files: ['src/app/core/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': restrict(
        {
          group: ['@shared', '@layout', '@modules/*'],
          message: 'core must not depend on shared, layout or modules.',
        },
        noRelativeEscape('core'),
      ),
    },
  },
  {
    files: ['src/app/shared/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': restrict(
        {
          group: ['@layout', '@modules/*'],
          message: 'shared must not depend on layout or modules.',
        },
        noRelativeEscape('shared'),
      ),
    },
  },
  {
    files: ['src/app/layout/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': restrict(
        {
          group: ['@modules/*'],
          message: 'layout must not depend on modules; modules register nav items via NAV_ITEMS.',
        },
        noRelativeEscape('layout'),
      ),
    },
  },
  {
    files: ['src/app/modules/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': restrict(
        { group: ['@layout'], message: 'modules must not depend on layout.' },
        {
          group: [
            '@angular/material/table',
            '@angular/material/sort',
            '@angular/material/paginator',
            '@angular/material/snack-bar',
          ],
          message:
            'Use the @shared/ui wrappers (DataTable, NotificationService for toasts, ConfirmService for confirmations); form controls, buttons, icons and dialogs may come from @angular/material directly.',
        },
        noDeepModuleImports,
        {
          regex: '^\\.\\./\\.\\./',
          message:
            "Do not reach outside the module with relative imports; use '@core', '@shared' or '@modules/<name>'.",
        },
      ),
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        noSpecImports,
        noTestingImports,
        noMenuWithoutFocus,
        noNameWithoutLang,
      ],
    },
  },
  {
    // The rule is replaced as a whole, so what holds here too is repeated.
    files: ['src/**/*.spec.ts', 'src/**/testing.ts', 'src/**/testing/**/*.ts'],
    rules: {
      'no-restricted-syntax': ['error', noSpecImports],
    },
  },
  {
    files: ['e2e/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TemplateLiteral > TemplateElement ~ TemplateElement[value.raw=/^\\S*@/]',
          message:
            "Two specs with the same address break a run of the whole suite. Use uniqueEmail('prefix') from support.ts.",
        },
        noSpecImports,
        noOptionClicks,
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    extends: [eslint.configs.recommended],
    languageOptions: {
      globals: {
        AbortController: 'readonly',
        TextDecoderStream: 'readonly',
        URL: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
      // Only a use in the same scope, which always fails. A function may use what is defined below it.
      'no-use-before-define': ['error', { functions: false, classes: false, variables: false }],
    },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {
      'no-restricted-syntax': ['error', ...templateRules, noDisabledWithoutReason],
    },
  },
  {
    // A component that only a test has can be disabled without a word.
    files: ['**/*.spec.ts/*.html'],
    rules: { 'no-restricted-syntax': ['error', ...templateRules] },
  },
]);
