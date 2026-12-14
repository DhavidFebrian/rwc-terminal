import React from 'react';
import {
  LayoutGrid,
  DownloadCloud,
  UploadCloud,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  UserCheck,
  BarChart3,
  Instagram,
  Settings,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';

const NAV_SECTIONS = [
  {
    titleKey: 'secPortalTools',
    items: [
      { id: 'dashboard', labelKey: 'navDashboard', subtitleKey: 'navDashboardSub', icon: LayoutGrid },
      { id: 'download-tool', labelKey: 'navDownload', subtitleKey: 'navDownloadSub', icon: DownloadCloud },
      { id: 'upload-tool', labelKey: 'navUpload', subtitleKey: 'navUploadSub', icon: UploadCloud },
    ],
  },
  {
    titleKey: 'secSfrdSheets',
    items: [
      { id: 'production', labelKey: 'navProduction', subtitleKey: 'navProductionSub', icon: CalendarClock },
      { id: 'task-edit', labelKey: 'navTaskEdit', subtitleKey: 'navTaskEditSub', icon: ClipboardCheck },
      { id: 'weekly-meeting', labelKey: 'navWeeklyMeeting', subtitleKey: 'navWeeklyMeetingSub', icon: ClipboardList },
      { id: 'absensi', labelKey: 'navAbsensi', subtitleKey: 'navAbsensiSub', icon: UserCheck },
      { id: 'analytics', labelKey: 'navAnalytics', subtitleKey: 'navAnalyticsSub', icon: BarChart3 },
      { id: 'ig-mockup', labelKey: 'navIgMockup', subtitleKey: 'navIgMockupSub', icon: Instagram },
    ],
  },
  {
    titleKey: 'secSystem',
    items: [
      { id: 'settings', labelKey: 'navSettings', subtitleKey: 'navSettingsSub', icon: Settings },
    ],
  },
];

export default function Sidebar({ activeTab, onSelectTab, collapsed, onToggleCollapse }) {
  const { t } = useLanguage();
  return (
    <aside
      className={`rwc-sidebar ${
        collapsed ? 'w-[68px]' : 'w-60'
      } bg-[#0E1118] border-r border-white/[0.06] flex flex-col justify-between transition-all duration-200 shrink-0`}
    >
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        <div className="flex items-center justify-between px-2 pb-2 border-b border-white/[0.05]">
          {!collapsed && (
            <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              {t('navigation')}
            </span>
          )}
          <button
            onClick={onToggleCollapse}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors ml-auto"
            title={collapsed ? t('expandSidebar') : t('collapseSidebar')}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {NAV_SECTIONS.map((section) => (
          <div key={section.titleKey} className="space-y-1">
            {!collapsed && (
              <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                {t(section.titleKey)}
              </div>
            )}
            {section.items.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const label = t(item.labelKey);
              const subtitle = t(item.subtitleKey);
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  title={collapsed ? label : undefined}
                  className={`rwc-nav-item w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left transition-all relative group ${
                    active
                      ? 'rwc-nav-active bg-amber-400/12 text-amber-300 border border-amber-400/25 shadow-sm shadow-amber-500/5'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  {active && (
                    <span className="rwc-nav-indicator absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-amber-400" />
                  )}
                  <Icon
                    className={`w-[17px] h-[17px] shrink-0 ${
                      active ? 'text-amber-400' : 'text-zinc-400 group-hover:text-zinc-200'
                    }`}
                  />
                  {!collapsed && (
                    <div className="min-w-0">
                      <div className={`text-[12.5px] font-semibold leading-tight truncate ${active ? 'text-white' : ''}`}>
                        {label}
                      </div>
                      <div className="text-[10.5px] text-zinc-500 truncate mt-0.5">{subtitle}</div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Bottom Quick Web Link */}
      <div className="p-3 border-t border-white/[0.05]">
        <button
          onClick={() => window.rwcApi?.openExternal('https://raywhitecipete.net/SocialMedia/Home')}
          title={t('openOriginalWebTitle')}
          className="w-full flex items-center justify-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-white bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.06] transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          {!collapsed && <span className="truncate">{t('openOriginalWeb')}</span>}
        </button>
      </div>
    </aside>
  );
}
