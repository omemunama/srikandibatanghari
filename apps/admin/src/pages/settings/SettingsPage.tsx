import { SingletonPage } from '@/pages/singleton/SingletonPage'

/** Pengaturan Perusahaan: name, contact (WhatsApp, email), social links, logo and SEO. Live on save, no status. */
export function SettingsPage() {
  return <SingletonPage kind="settings" />
}
