import test from 'node:test';
import assert from 'node:assert/strict';
import {
	coAuthorRefIds,
	postInLabNotesPublicArchive,
	slugByIdFromTagDocs
} from './lab-notes-archive-scope.mjs';

test('slugByIdFromTagDocs', () => {
	const map = slugByIdFromTagDocs([
		{ id: 't1', slug: 'lab-notes' },
		{ id: 't2', slug: 'people-first' }
	]);
	assert.equal(map.get('t1'), 'lab-notes');
});

test('postInLabNotesPublicArchive', () => {
	const slugById = new Map([
		['ln', 'lab-notes'],
		['pf', 'people-first']
	]);
	assert.equal(
		postInLabNotesPublicArchive({ tags: [{ _ref: 'ln' }] }, slugById),
		true
	);
	assert.equal(
		postInLabNotesPublicArchive({ tags: [{ _ref: 'ln' }, { _ref: 'pf' }] }, slugById),
		false
	);
});

test('coAuthorRefIds', () => {
	assert.deepEqual(coAuthorRefIds({ coAuthors: [{ _ref: 'a' }, 'b'] }), ['a', 'b']);
});