'use strict';

/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',

  // ── Collect coverage only from production source files ──
  collectCoverageFrom: ['analyze/**/*.js'],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html', 'clover'],

  // ── Enforce minimum thresholds ────────────────────────────
  coverageThreshold: {
    global: {
      branches:   85,
      functions:  90,
      lines:      90,
      statements: 90,
    },
  },

  // ── Reporters: default console output + JUnit XML for CI ─
  reporters: [
    'default',
    [
      'jest-junit',
      {
        outputDirectory: 'reports',
        outputName:      'junit.xml',
        classNameTemplate: '{classname}',
        titleTemplate:   '{title}',
        ancestorSeparator: ' › ',
      },
    ],
  ],

  // ── Explicit test match (all *.test.js in __tests__) ─────
  testMatch: ['**/__tests__/**/*.test.js'],

  // ── Verbose output for BDD readability ───────────────────
  verbose: true,
};
