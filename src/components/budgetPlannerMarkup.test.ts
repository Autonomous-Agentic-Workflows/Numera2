import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import BudgetPlanner from '../../components/BudgetPlanner';

describe('BudgetPlanner markup', () => {
  it('renders saved budget targets as editable fields', () => {
    const html = renderToStaticMarkup(
      React.createElement(BudgetPlanner, {
        targets: { arTarget: 15000, apTarget: 5000, creditTarget: 2500 },
        actuals: { ar: 1000, ap: 2000, credit: 500 },
        onUpdate: () => {},
      }),
    );
    assert.match(html, /15000/);
    assert.match(html, /5000/);
    assert.match(html, /2500/);
    assert.match(html, /<input/);
  });
});