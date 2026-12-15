import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FeaturedDeskRecommendationModal } from './FeaturedDeskRecommendationModal';
import { GroupTeam } from '../../types';

const sampleDesks: GroupTeam[] = [
  {
    id: 'desk-1',
    name: 'AICTE Idea Lab Core',
    description: 'Hardware prototyping, 3D printing, and multidisciplinary robotics projects.',
    category: 'AICTE Idea Lab',
    department: 'ECE',
    leaderId: 'admin-1',
    membersCount: 42,
    meetingTime: 'Tue & Thu 4:00 PM',
    room: 'Block A - 102',
    avatar: '',
    coverImage: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
    iconKey: 'lightbulb',
    members: [],
    joiningPolicy: 'open',
    isFeatured: true,
    featuredOrder: 1
  },
  {
    id: 'desk-2',
    name: 'AI & ML Research Cell',
    description: 'Applied machine learning research, model evaluation, and technical workshops.',
    category: 'Research Cell',
    department: 'CSE',
    leaderId: 'admin-1',
    membersCount: 18,
    meetingTime: 'Fri 3:30 PM',
    room: 'Tech Hub 204',
    avatar: '',
    iconKey: 'cpu',
    members: [],
    joiningPolicy: 'approval',
    isFeatured: true,
    featuredOrder: 2
  }
];

test('FeaturedDeskRecommendationModal renders null when closed or desks list is empty', () => {
  const closedHtml = renderToStaticMarkup(
    React.createElement(FeaturedDeskRecommendationModal, {
      isOpen: false,
      desks: sampleDesks,
      pendingDeskIds: new Set<string>(),
      submittingDeskId: null,
      onJoinDesk: () => {},
      onExploreDesks: () => {},
      onMaybeLater: () => {}
    })
  );
  assert.equal(closedHtml, '');

  const emptyHtml = renderToStaticMarkup(
    React.createElement(FeaturedDeskRecommendationModal, {
      isOpen: true,
      desks: [],
      pendingDeskIds: new Set<string>(),
      submittingDeskId: null,
      onJoinDesk: () => {},
      onExploreDesks: () => {},
      onMaybeLater: () => {}
    })
  );
  assert.equal(emptyHtml, '');
});

test('FeaturedDeskRecommendationModal renders required heading, subtitle, CTAs, desk info, and images', () => {
  const html = renderToStaticMarkup(
    React.createElement(FeaturedDeskRecommendationModal, {
      isOpen: true,
      desks: sampleDesks,
      pendingDeskIds: new Set(['desk-2']),
      submittingDeskId: null,
      errorMessage: 'Network timeout while joining.',
      onClearError: () => {},
      onJoinDesk: () => {},
      onExploreDesks: () => {},
      onMaybeLater: () => {}
    })
  );

  assert.match(html, /Find Your Campus Desk!/);
  assert.match(html, /Discover a desk that matches your interests and get connected\./);
  assert.match(html, /Explore Desks/);
  assert.match(html, /Maybe Later/);
  assert.match(html, /AICTE Idea Lab Core/);
  assert.match(html, /AI &amp; ML Research Cell/);
  assert.match(html, /42 Members/);
  assert.match(html, /18 Members/);
  assert.match(html, /Block A - 102/);
  assert.match(html, /Join Desk/);
  assert.match(html, /Pending Approval/);
  assert.match(html, /Network timeout while joining\./);
  assert.match(html, /https:\/\/res\.cloudinary\.com\/demo\/image\/upload\/f_auto,q_auto\/sample\.jpg/);
});
