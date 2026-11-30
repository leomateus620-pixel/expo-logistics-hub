import { Building2, Flag, Landmark, MapPin, Store, Tent, Trees, Utensils } from 'lucide-react';

/** The same persisted anchor classification identifies a structure on its card and map sheet. */
export function FoodStructureIcon({classification,className}:{classification:string;className?:string}) {
  const icons={PAVILION:Building2,EVENT_VENUE:Landmark,FOOD_AREA:Store,RESTAURANT:Utensils,
    PEDESTRIAN_PATH:Trees,LIVESTOCK_AREA:Tent,ATTRACTION:Flag};
  const Icon=icons[classification as keyof typeof icons]||MapPin;
  return <Icon aria-hidden="true" className={className}/>;
}
