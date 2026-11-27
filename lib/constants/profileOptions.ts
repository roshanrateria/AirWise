import type {
  CommuteMode,
  CookingFuel,
  HeatingType,
  SensitiveGroup,
  WindowDraftLevel,
} from '../types';

export const SENSITIVE_GROUP_OPTIONS: ReadonlyArray<{ id: SensitiveGroup; label: string }> = [
  { id: 'children', label: 'Young Children' },
  { id: 'elderly', label: 'Older Adults' },
  { id: 'asthma', label: 'Asthma / Respiratory' },
  { id: 'pregnant', label: 'Pregnancy' },
  { id: 'outdoor_worker', label: 'Outdoor Commuter' },
];

export const COMMUTE_MODE_OPTIONS: ReadonlyArray<{ value: CommuteMode; label: string }> = [
  { value: 'car_solo', label: 'Solo Petrol / Diesel Car' },
  { value: 'car_ev', label: 'Electric / Plug-In Hybrid' },
  { value: 'transit', label: 'Metro / Bus Transit' },
  { value: 'bike_walk', label: 'Walking / Cycling' },
  { value: 'wfh', label: 'Work / Study from Home' },
];

export const COOKING_FUEL_OPTIONS: ReadonlyArray<{ value: CookingFuel; label: string }> = [
  { value: 'gas', label: 'Gas Stove' },
  { value: 'induction_electric', label: 'Induction / Electric' },
  { value: 'solid_wood_coal', label: 'Wood / Charcoal' },
];

export const HEATING_TYPE_OPTIONS: ReadonlyArray<{ value: HeatingType; label: string }> = [
  { value: 'space_heater', label: 'Electric Space Heater' },
  { value: 'electric_heat_pump', label: 'Heat Pump' },
  { value: 'central_gas', label: 'Central Gas Furnace' },
  { value: 'wood_stove', label: 'Wood / Pellet Stove' },
];

export const WINDOW_DRAFT_OPTIONS: ReadonlyArray<{ value: WindowDraftLevel; label: string }> = [
  { value: 'sealed', label: 'Tight / Weatherstripped' },
  { value: 'moderate', label: 'Average Sealing' },
  { value: 'drafty', label: 'Drafty / Older Frames' },
];
