// Coding-practice profiles shown next to the academy courses.
// Figures read from the public profiles on 11 Dec 2026. Update them by hand when they change.
// `solved` feeds the "Problems solved" total; `items` are earned badges and certificates only.
window.CODING_DATA = {
  platforms: [
    {
      id: 'leet',
      name: 'LeetCode',
      short: 'LeetCode',
      profile: 'https://leetcode.com/u/ankit77parekh/',
      solved: 40,
      metrics: [
        { label: 'Solved', value: '40' }
      ],
      difficulty: { easy: 25, medium: 15, hard: 0 },
      items: []
    },
    {
      id: 'hr',
      name: 'HackerRank',
      short: 'HackerRank',
      profile: 'https://www.hackerrank.com/profile/ankit77parekh',
      solved: 26,
      metrics: [
        { label: 'Problem Solving', value: '3★' },
        { label: 'Solved', value: '26' },
        { label: 'Points', value: '286' }
      ],
      stars: [
        { skill: 'Problem Solving', stars: 3 }
      ],
      items: [
        { title: 'Problem Solving · 3 stars', kind: 'badge', label: 'Badge', href: 'https://www.hackerrank.com/profile/ankit77parekh' }
      ]
    },
    {
      id: 'gfg',
      name: 'GeeksforGeeks',
      short: 'GfG',
      profile: 'https://www.geeksforgeeks.org/profile/ankit77parekh',
      solved: 47,
      metrics: [
        { label: 'Solved', value: '47' },
        { label: 'Coding score', value: '83' },
        { label: 'Medium + Hard', value: '17' }
      ],
      // GfG's School and Basic levels are counted as Easy here (1 + 16 + 13).
      difficulty: { easy: 30, medium: 16, hard: 1 },
      items: []
    }
  ]
};
