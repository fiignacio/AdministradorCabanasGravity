import { useState } from 'react';
import { Bell, X, CheckCircle2, Globe } from 'lucide-react';
import { useStore } from '../store/useStore';

export default function AdminNotifications() {
  const {
    adminNotifications,
    markNotificationRead,
    markAllNotificationsRead
  } = useStore();
  const [isOpen, setIsOpen] = useState(false);

  const unreadWebNotifications = (adminNotifications || []).filter((n) => !n.read);
  const totalAlerts = unreadWebNotifications.length;

  return (
    <div style={{ position: 'relative' }}>
      <button
        className="btn-icon"
        onClick={() => setIsOpen(!isOpen)}
        style={{
          position: 'relative',
          background: isOpen ? 'rgba(0,0,0,0.06)' : 'transparent',
          padding: '8px',
          borderRadius: '50%'
        }}
        title="Avisos y Notificaciones Web para el Administrador"
      >
        <Bell size={22} color={totalAlerts > 0 ? 'var(--accent-primary)' : 'var(--text-secondary)'} />
        {totalAlerts > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '2px',
              right: '2px',
              background: '#ef4444',
              color: '#ffffff',
              borderRadius: '999px',
              padding: '2px 6px',
              fontSize: '0.7rem',
              fontWeight: '800',
              boxShadow: '0 0 0 2px #ffffff'
            }}
          >
            {totalAlerts}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="admin-notif-dropdown">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Bell size={18} color="var(--accent-primary)" />
              <h3 style={{ margin: 0, fontSize: '1rem', color: '#0f172a' }}>Avisos del Día (Admin)</h3>
            </div>
            <button className="btn-icon" onClick={() => setIsOpen(false)} style={{ padding: '2px' }}>
              <X size={18} />
            </button>
          </div>

          <div style={{ background: 'linear-gradient(135deg, #fef3c7 0%, #fed7aa 100%)', padding: '0.75rem 1rem', borderRadius: '12px', marginBottom: '1rem', border: '1px solid #fcd34d' }}>
            <div style={{ fontSize: '0.8rem', color: '#78350F', fontWeight: '700', marginBottom: '0.4rem' }}>
              📲 Notificaciones Nativas Móvil &amp; Web
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={async () => {
                  const { requestNotificationPermission, sendNativeNotification } = await import('../utils/notifications');
                  const granted = await requestNotificationPermission();
                  if (granted) {
                    sendNativeNotification('🔔 Notificaciones Activadas', '¡Sonido, vibración y banners nativos activados correctamente!');
                  }
                }}
                style={{ flex: 1, padding: '0.4rem 0.6rem', fontSize: '0.75rem', fontWeight: '700', background: '#8C5A32', color: '#ffffff', border: 'none', borderRadius: '8px', cursor: 'pointer' }}
              >
                Activar Permiso 📲
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { sendNativeNotification } = await import('../utils/notifications');
                  sendNativeNotification('🔔 Prueba de Sonido y Vibración', 'Cabañas Manuara: Dispositivo vibrando y sonando.');
                }}
                style={{ flex: 1, padding: '0.4rem 0.6rem', fontSize: '0.75rem', fontWeight: '700', background: '#ffffff', color: '#78350F', border: '1px solid #d97706', borderRadius: '8px', cursor: 'pointer' }}
              >
                Probar Vibra/Sonido 🔔
              </button>
            </div>
          </div>

          {totalAlerts === 0 ? (
            <div style={{ textAlign: 'center', padding: '1.5rem 0', color: '#64748b', fontSize: '0.9rem' }}>
              <CheckCircle2 size={32} color="#22c55e" style={{ margin: '0 auto 0.5rem auto' }} />
              <span>¡Sin solicitudes web pendientes por revisar!</span>
            </div>
          ) : (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#d97706', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Globe size={13} /> Solicitudes Web ({unreadWebNotifications.length})
                </span>
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  Marcar todas leídas
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                {unreadWebNotifications.map((notif) => (
                  <div
                    key={notif.id}
                    style={{
                      background: '#fffbeb',
                      padding: '0.75rem',
                      borderRadius: '10px',
                      border: '1px solid #fde68a',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '0.5rem'
                    }}
                  >
                    <div style={{ fontSize: '0.8rem', color: '#1e293b' }}>
                      <strong style={{ display: 'block', color: '#92400e', marginBottom: '2px' }}>{notif.title}</strong>
                      <span>{notif.message}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => markNotificationRead(notif.id)}
                      title="Marcar como leída"
                      style={{ background: '#ffffff', border: '1px solid #fcd34d', borderRadius: '6px', padding: '3px 7px', fontSize: '0.7rem', fontWeight: 600, color: '#92400e', cursor: 'pointer', flexShrink: 0 }}
                    >
                      OK
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
