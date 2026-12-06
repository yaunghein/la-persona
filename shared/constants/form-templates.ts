import type { FormTemplate } from '~~/shared/contracts/form';

/** Starting points every organization gets; copied on use like any template. */
export const BUILT_IN_FORM_TEMPLATES: FormTemplate[] = [
  {
    id: 'built-in-opportunity-application',
    name: 'Opportunity application',
    isBuiltIn: true,
    updatedAt: null,
    fields: [
      {
        id: 'cover-note',
        type: 'textarea',
        label: 'Why are you a good fit?',
        required: true,
        helpText:
          'A few lines about your experience and what draws you to this.',
        placeholder: '',
      },
      {
        id: 'resume',
        type: 'file',
        label: 'CV / Resume',
        required: true,
        helpText: 'PDF preferred, up to 10 MB.',
        placeholder: '',
      },
      {
        id: 'portfolio',
        type: 'input',
        inputType: 'text',
        label: 'Portfolio or LinkedIn link',
        required: false,
        helpText: '',
        placeholder: 'https://',
      },
      {
        id: 'start-date',
        type: 'input',
        inputType: 'text',
        label: 'When could you start?',
        required: false,
        helpText: '',
        placeholder: 'e.g. Immediately, or 1 month notice',
      },
    ],
  },
  {
    id: 'built-in-lead-capture',
    name: 'Lead capture',
    isBuiltIn: true,
    updatedAt: null,
    fields: [
      {
        id: 'name',
        type: 'input',
        inputType: 'text',
        label: 'Your name',
        required: true,
        helpText: '',
        placeholder: '',
      },
      {
        id: 'email',
        type: 'input',
        inputType: 'email',
        label: 'Email',
        required: true,
        helpText: '',
        placeholder: 'you@example.com',
      },
      {
        id: 'phone',
        type: 'input',
        inputType: 'phone',
        label: 'Phone',
        required: false,
        helpText: '',
        placeholder: '',
      },
      {
        id: 'interest',
        type: 'radio',
        label: 'What are you interested in?',
        required: false,
        helpText: '',
        placeholder: '',
        options: [
          { id: 'products', label: 'Products' },
          { id: 'partnership', label: 'Partnership' },
          { id: 'other', label: 'Something else' },
        ],
      },
    ],
  },
];
