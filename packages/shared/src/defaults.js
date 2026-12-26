export const DEFAULT_BUSINESS_CONFIG = {
  businessName: 'Cabañas Manuara',
  administratorName: 'Administrador Principal',
  primaryColor: '#8C5A32',
  contactPhone: '+56 9 8456 2244',
  contactEmail: 'cabanasmanuara@gmail.com',
  logoUrl: '/images/logo_manuara.png',
  isSetupCompleted: true
};

export const DEFAULT_PRICES = {
  highSeasonAdult: 35000,
  lowSeasonAdult: 30000,
  child: 15000,
  vehicleDailyRate: 40000
};

export const DEFAULT_SEASON_CONFIG = {
  highSeasonMonths: [11, 0, 1, 2, 3], // 11=Dic, 0=Ene, 1=Feb, 2=Mar, 3=Abr
  highSeasonName: 'Temporada Alta',
  lowSeasonName: 'Temporada Baja'
};

export const DEFAULT_DISCOUNT_CONFIG = {
  enableGroupDiscount: true,
  groupMinGuests: 10,
  groupRatePerAdult: 25000,
  enableDurationDiscount: false,
  durationMinNights: 7,
  durationDiscountPercent: 10
};

export const DEFAULT_CABINS = [
  { id: '1', name: 'Cabaña Grande', type: 'large', maxCapacity: 6, color: '#D35400', owner: 'Dueño 1' },
  { id: '2', name: 'Cabaña Pequeña', type: 'small', maxCapacity: 3, color: '#556B2F', owner: 'Dueño 1' },
  { id: '3', name: 'Cabaña Mediana 1', type: 'medium', maxCapacity: 4, color: '#B8860B', owner: 'Dueño 2' },
  { id: '4', name: 'Cabaña Mediana 2', type: 'medium', maxCapacity: 4, color: '#CD853F', owner: 'Dueño 2' }
];
