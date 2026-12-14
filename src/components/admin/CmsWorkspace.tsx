'use client';

import React from 'react';
import { Image as ImageIcon, Megaphone, Navigation } from 'lucide-react';
import { AdminSubTabs, useAdminTab, type AdminSubTabItem } from './AdminSubTabs';
import { CmsAnnouncementEditor } from './CmsAnnouncementEditor';
import { CmsNavAndHeroManager } from './CmsNavAndHeroManager';
import type { PopularCategoryCardConfig } from '@/lib/store-config';

const CMS_TAB_KEYS = ['navigation', 'hero', 'announcements'] as const;
type CmsTabKey = (typeof CMS_TAB_KEYS)[number];

interface CmsWorkspaceProps {
  announcements: Array<{
    id: string;
    text: string;
    linkHref: string;
    active: boolean;
    startsAt: string | null;
    endsAt: string | null;
    createdAt: string;
  }>;
  navItems: Array<{
    id: string;
    location: string;
    label: string;
    href: string;
    sortOrder: number;
    visible: boolean;
  }>;
  heroImageUrl: string;
  popularCategories?: PopularCategoryCardConfig[];
  menuCategories?: Array<{ id: string; name: string; slug: string; imageUrl: string | null }>;
  initialTab?: string;
}

export function CmsWorkspace({
  announcements,
  navItems,
  heroImageUrl,
  popularCategories,
  menuCategories,
  initialTab,
}: CmsWorkspaceProps) {
  const [activeTab, setActiveTab] = useAdminTab<CmsTabKey>(
    CMS_TAB_KEYS,
    'navigation',
    initialTab
  );

  const tabs: AdminSubTabItem[] = [
    {
      key: 'navigation',
      label: 'Header & Footer Menus',
      description: 'Edit storefront header and footer navigation links and visibility.',
      icon: Navigation,
      badge: navItems.length,
    },
    {
      key: 'hero',
      label: 'Hero & Media',
      description: 'Manage the DB-backed homepage hero showcase image and presets.',
      icon: ImageIcon,
    },
    {
      key: 'announcements',
      label: 'Announcements',
      description: 'Publish live top-bar promotional announcement banners.',
      icon: Megaphone,
      badge: announcements.filter((a) => a.active).length,
      badgeTone: announcements.some((a) => a.active) ? 'ok' : 'default',
    },
  ];

  return (
    <div className="space-y-6">
      <AdminSubTabs
        tabs={tabs}
        activeTab={activeTab}
        onChange={(key) => setActiveTab(key as CmsTabKey)}
        ariaLabel="Website and CMS tabs"
      />

      {activeTab === 'navigation' && (
        <CmsNavAndHeroManager
          heroImageUrl={heroImageUrl}
          navItems={navItems}
          section="navigation"
        />
      )}

      {activeTab === 'hero' && (
        <CmsNavAndHeroManager
          heroImageUrl={heroImageUrl}
          navItems={navItems}
          popularCategories={popularCategories}
          menuCategories={menuCategories}
          section="hero"
        />
      )}

      {activeTab === 'announcements' && (
        <CmsAnnouncementEditor announcements={announcements} />
      )}
    </div>
  );
}
