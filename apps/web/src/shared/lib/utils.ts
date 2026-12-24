import { createCn } from 'cn/config';

export const cn = createCn({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: [
            '3xs',
            '2xs',
            'caption',
            'ui',
            'prose',
            'lead',
            'section',
            'card-title',
            'subpage-title',
            'page-title',
          ],
        },
      ],
      tracking: [{ tracking: ['pr-title', 'pr-subheading'] }],
      rounded: [{ rounded: ['paper'] }],
      shadow: [{ shadow: ['paper', 'row'] }],
      'max-w': [{ 'max-w': ['code-wide', 'reading', 'commit'] }],
    },
  },
});
