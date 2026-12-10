'use client';

import React from 'react';
import {
  FolderKanban,
  PlusCircle,
  SlidersHorizontal,
  UtensilsCrossed,
} from 'lucide-react';
import { AdminSubTabs, useAdminTab, type AdminSubTabItem } from './AdminSubTabs';
import { CatalogManager } from './CatalogManager';
import { ModifiersManager } from './ModifiersManager';

const CATALOG_TAB_KEYS = ['products', 'categories', 'add-product', 'modifiers'] as const;
type CatalogTabKey = (typeof CATALOG_TAB_KEYS)[number];

type CatalogData = Parameters<typeof CatalogManager>[0]['data'];
type ModifierGroupRow = Parameters<typeof ModifiersManager>[0]['modifierGroups'][number];

export function CatalogWorkspace({
  data,
  modifierGroups,
  initialTab,
}: {
  data: CatalogData;
  modifierGroups: ModifierGroupRow[];
  initialTab?: string;
}) {
  const [activeTab, setActiveTab] = useAdminTab<CatalogTabKey>(
    CATALOG_TAB_KEYS,
    'products',
    initialTab
  );

  const tabs: AdminSubTabItem[] = [
    {
      key: 'products',
      label: 'Menu Products',
      description: 'Search, filter by category, toggle stock/availability, and edit product pricing or variants.',
      icon: UtensilsCrossed,
      badge: data.products.length,
    },
    {
      key: 'categories',
      label: 'Categories',
      description: 'Create new menu categories, edit display order, images, and default prep stations.',
      icon: FolderKanban,
      badge: data.categories.length,
    },
    {
      key: 'add-product',
      label: 'Add Product',
      description: 'Add a single-item or multi-variant menu dish with GST and visibility settings.',
      icon: PlusCircle,
    },
    {
      key: 'modifiers',
      label: 'Modifiers & Extras',
      description: 'Manage salads, sauces, paid add-ons, banquet choice groups, and bulk category assignment.',
      icon: SlidersHorizontal,
      badge: modifierGroups.length,
    },
  ];

  return (
    <div className="space-y-6">
      <AdminSubTabs
        tabs={tabs}
        activeTab={activeTab}
        onChange={(key) => setActiveTab(key as CatalogTabKey)}
        ariaLabel="Catalogue and menu tabs"
      />

      {activeTab === 'products' && <CatalogManager data={data} view="products" />}
      {activeTab === 'categories' && <CatalogManager data={data} view="categories" />}
      {activeTab === 'add-product' && <CatalogManager data={data} view="add-product" />}
      {activeTab === 'modifiers' && (
        <ModifiersManager
          modifierGroups={modifierGroups}
          categories={data.categories.map((c) => ({
            id: c.id,
            name: c.name,
            productCount: c.productCount,
          }))}
        />
      )}
    </div>
  );
}
