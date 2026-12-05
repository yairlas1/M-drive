import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { fetchSiteContactSettings } from '../services/firestoreService';
import { DEFAULT_CONTACT_SETTINGS, type SiteContactSettings } from '../types/mdrive';

interface SiteSettingsContextValue {
  contactSettings: SiteContactSettings;
  loading: boolean;
  refreshContactSettings: () => Promise<void>;
}

const SiteSettingsContext = createContext<SiteSettingsContextValue | undefined>(undefined);

export function SiteSettingsProvider({ children }: { children: React.ReactNode }) {
  const [contactSettings, setContactSettings] = useState<SiteContactSettings>(DEFAULT_CONTACT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refreshContactSettings = useCallback(async () => {
    try {
      const data = await fetchSiteContactSettings();
      setContactSettings(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshContactSettings();
  }, [refreshContactSettings]);

  return (
    <SiteSettingsContext.Provider
      value={{
        contactSettings,
        loading,
        refreshContactSettings,
      }}
    >
      {children}
    </SiteSettingsContext.Provider>
  );
}

export function useSiteSettings(): SiteSettingsContextValue {
  const ctx = useContext(SiteSettingsContext);
  if (!ctx) {
    throw new Error('useSiteSettings must be used inside SiteSettingsProvider');
  }
  return ctx;
}
