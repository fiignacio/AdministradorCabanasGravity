import { useState, useRef } from 'react';
import { usePublicStore } from '../store/usePublicStore';
import { useBookingQuote } from '../hooks/useBookingQuote';
import SiteHeader from '../components/SiteHeader';
import HeroSection from '../components/HeroSection';
import HospitalitySection from '../components/HospitalitySection';
import CabinsSection from '../components/CabinsSection';
import MobilitySection from '../components/MobilitySection';
import BookingSection from '../components/BookingSection';
import LocationSection from '../components/LocationSection';
import FaqSection from '../components/FaqSection';
import SiteFooter from '../components/SiteFooter';
import BookingRequestDialog from '../components/BookingRequestDialog';
import './PublicAvailability.css';

/**
 * Public landing page and real-time availability/booking portal for Cabañas Manuara.
 */
export default function PublicAvailability() {
  const { businessConfig, cabins, cars, tours } = usePublicStore();
  const dialogRef = useRef(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [liveStatus, setLiveStatus] = useState('');

  const brandName = businessConfig?.businessName || 'Cabañas Manuara';
  const brandLogo = businessConfig?.logoUrl || '/images/logo_manuara.png';
  const brandPhone = businessConfig?.contactPhone || '+56 9 8456 2244';
  const brandEmail = businessConfig?.contactEmail || 'cabanasmanuara@gmail.com';
  const cleanPhoneDigits = brandPhone.replace(/\D/g, '') || '56984562244';

  const openDialog = () => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  };

  const closeDialog = () => {
    const dialog = dialogRef.current;
    if (dialog && dialog.open) dialog.close();
  };

  const quote = useBookingQuote({
    brandName,
    cleanPhoneDigits,
    onOpenDialog: openDialog,
    announceStatus: setLiveStatus
  });

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setLiveStatus('Enlace copiado al portapapeles.');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setLiveStatus('No se pudo copiar el enlace automáticamente.');
    }
  };

  const handleSelectCabin = (cabin) => {
    quote.setSelectedCabinId(String(cabin.id));
    setLiveStatus(`${cabin.name} seleccionada en el cotizador.`);
  };

  return (
    <div className="manuara-site" id="inicio">
      <a href="#contenido-principal" className="skip-link visually-hidden">
        Saltar al contenido principal
      </a>

      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {liveStatus}
      </div>

      <SiteHeader
        brandName={brandName}
        brandLogo={brandLogo}
        copiedLink={copiedLink}
        onCopyLink={handleCopyLink}
      />

      <main id="contenido-principal">
        <HeroSection />
        <HospitalitySection brandName={brandName} />
        <CabinsSection cabins={cabins} onSelectCabin={handleSelectCabin} />
        <MobilitySection cars={cars} tours={tours} />
        <BookingSection quote={quote} brandName={brandName} />
        <LocationSection brandName={brandName} />
        <FaqSection />
      </main>

      <SiteFooter
        brandName={brandName}
        brandLogo={brandLogo}
        brandPhone={brandPhone}
        brandEmail={brandEmail}
        cleanPhoneDigits={cleanPhoneDigits}
      />

      <BookingRequestDialog dialogRef={dialogRef} onClose={closeDialog} quote={quote} />
    </div>
  );
}
