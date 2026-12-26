import {
  useParkStore,
  useParkExtension,
  useParkCameraLease,
  useIsolatedPark,
  bindParkCanvas,
} from "../../state/useCommercialMapStore";
import { CessionMarkers } from './CessionMarkers';
import { captureTimelineView, type TimelineViewReader } from '../../timeline/timelineCamera';
import { TimelineLots } from '../../timeline/TimelineLots';
import type { ReplaySession } from '../../timeline/replaySession';
import { ParkAppearanceContext, type ParkQualityPreference } from '../../state/parkAppearance';
import { EventCenterForecourt } from './EventCenterForecourt';
import { VisitorGateGrille, VisitorGateFences } from './VisitorGateGrilles';
import { isVisitorGrilleGate, visitorGateProfile } from '../../utils/visitorGateArchitecture';
import { LunarLaunchHud } from '../LunarLaunchHud';
import { InteriorViewControls } from '../InteriorViewControls';
import { PavilionConnectedComplex } from './pavilions/PavilionConnectedComplex';
import { PavilionTreePitEdges } from './pavilions/PavilionTreePitEdges';
import { BrigadaMilitaryWing } from './pavilions/BrigadaMilitaryWing';
import { BrigadaMilitaryWingConnection } from './pavilions/BrigadaMilitaryWingConnection';
import { createBrigadaMilitaryWingLayout } from '../../utils/brigadaMilitaryWing';
import { useVisitStore } from '../../visit/useVisitStore';
import { useVisitCameraLease } from '../../visit/useVisitCameraLease';
import { useSoyHarvestCameraLease } from '../../harvest/useSoyHarvestCameraLease';
import { useSoyHarvestStore } from '../../harvest/useSoyHarvestStore';
import { isSoyHarvestCameraOwned } from '../../harvest/soyHarvestOwnership';
import { SoyHarvestLayer } from '../../harvest/SoyHarvestLayer';
import { ChristmasLayer } from '../../christmas/ChristmasLayer';
import { isChristmasCameraOwned, useChristmasSession } from '../../christmas/christmasSession';
import { useChristmasCameraLease } from '../../christmas/useChristmasCameraLease';
import { clampInteriorPan, resolveInteriorView, interpolateInteriorOrbit } from '../../utils/interiorView';
import { resolveSaleInspectionInteriorView } from '../../utils/saleInspectionCamera';
import { publicLotOutlinePositions } from '../../public/publicLotOutline';
import { PUBLIC_NAVIGATION_SAVE_EVENT, savePublicNavigation, type PublicNavigation } from '../../public/publicNavigation';
import type { PublicExternalScenePolicy } from '../../public/publicScenePolicy';
import { groupMarkerAnchor, preparePublicSoldCompanyGeometry, type PublicSoldCompanyGroupInput } from '../../public/publicSoldCompanyGeometry';
import { usesPortraitPublicFraming } from '../../public/publicCameraFraming';
import { PublicScenePolicyContext, usePublicScenePolicy } from './PublicScenePolicyContext';
import { PublicContextGroup, PublicMaterialPool } from './PublicContextGroup';
import { PublicSoldContours } from './PublicSoldContours';
import { buildLotRowLayout, type RowAnchor } from '../../utils/lotRowAnchors';
import { PublicLotNumbers, PublicMapLabelLayoutFrame } from './PublicLotNumbers';
import { PublicMapLabelLayout } from './publicMapLabelLayout';
import type { PublicMapInventory } from '../../public/publicMapTypes';
import { resolveLotIdentity } from '../../utils/lotIdentity';
import { SoldLotLocks } from './SoldLotLocks';
import { ExternalLotFrames } from './ExternalLotFrames';
import { EXTERNAL_LOT_PALETTE, externalLotUsesGrass, isExternalPresentationLot, lotPresentationLift } from '../../utils/externalLotPresentation';
import { lotSurfaceDepthBias } from './groundMarkerProjection';
import { createExternalLotStatusAttributes, updateExternalLotStatusAttributes } from '../../utils/externalLotStatus';
import { installExternalLotPresentationDiagnostics, markExternalLotPresentationBatch } from '../../utils/externalLotPresentationDiagnostics';
import { toCommercialPhase, type Coordinate } from '../../types';
import { isSoldLot, soldLotSurfaceColor } from '../../utils/soldLotPresentation';
import { resolveLotTooltipPresentation } from '../../utils/lotTooltipPresentation';
import { useSceneResource } from "../../hooks/useSceneResource";
import {
  disposeInstancedMesh,
  disposeBatchedMesh,
} from "../../utils/instancedMeshDisposal";
import { PublicMapEnvironment } from './PublicMapEnvironment';
import { TerritorialOrientation } from './TerritorialOrientation';
import { territorialTreeObstacles } from '../../utils/territorialOrientation';
import { ARENA_CANONICAL_LAYOUT, arenaRect, arenaSourceToLocal, arenaVegetationAllowed } from '../../data/arenaCanonicalLayout';
import { createArenaParkingGeometry, isArenaParking } from '../../utils/arenaParkingGeometry';
import { LightingPerformanceProbe } from '../../diagnostics/LightingPerformanceProbe';
import { beginCommercialMapBoot, getCommercialMapBootSnapshot, markCommercialMapStage, measureCommercialMapSync } from '../../utils/performanceDiagnostics';
import { commercialMapDiagnosticsEnabled } from '../../utils/performanceDiagnostics';
// lovable resync: same snapshot as PR #123
import {
  Component,
  lazy,
  memo,
  Profiler,
  Suspense,
  type ErrorInfo,
  type ReactNode,
  type ComponentProps,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, type RootState, type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, useTexture } from '@react-three/drei';
import { CommercialMapSceneShaderWarmup } from './CommercialMapSceneShaderWarmup';
import { CommercialMapPresentation } from './CommercialMapPresentation';
import { useCommercialMapPresentationVisible } from './CommercialMapPresentationContext';
import { GastronomyStructureMarkers, type GastronomyMarkerAnchor } from './GastronomyStructureMarkers';
import { resolveGastronomyMarkerAnchor } from './gastronomyMarkerAnchor';
import { gastronomyPointPosition, isGastronomyRoofPoint } from '../../utils/gastronomyPointPlacement';
import { PavilionSalesProgressMarkers } from './PavilionSalesProgressMarkers';
import { countPavilionSalesProgress, pavilionSalesProgressAnchor } from './pavilionSalesProgress';
import { COMMERCIAL_MAP_PRESENTATION_EVENT, isCommercialMapPresentationVisible } from '../../utils/frameActivity';
import { readPreparedHeadquartersGeometry } from './headquarters/headquartersPreparationResource';
import { CommercialMapInteractiveBoot, DeferredSceneLayer, settleSceneMilestone } from './DeferredSceneLayer';
import { COMMERCIAL_MAP_CANONICAL_CONTENT, readCommercialMapQaQualityTier } from '../../utils/executionPolicy';
import { EssentialSceneLayer } from './EssentialSceneLayer';
import { commercialMapNavigationExtent } from '../../data/commercialMapSpatialBounds';
import { preloadBumperPhysics } from '../../utils/preloadBumperPhysics';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  CAMERA_PRESETS,
  CLASSIFICATION_COLORS,
  MAP_REFERENCE_HEIGHT,
  MAP_REFERENCE_WIDTH,
  OFFICIAL_REFERENCE_IMAGE,
  STATUS_CONFIG,
} from '../../constants';
import { geometryCentroid, withoutClosingPoint } from '../../utils/geometry';
import { applyContextualCameraViewOffset, contextualCameraViewOffset, fitCameraAboveContextualPanel, readContextualCameraViewOffset, readContextualViewportInsets, type ContextualCameraViewOffset } from '../../utils/contextualViewport';
import {
  isCameraNavigationMovement,
  isMapSelectionClick,
  isSelectableMapClassification,
  registerMapGestureGuard,
  resolveCameraTransitionDuration,
  resolveCameraTransitionProgress,
  selectionFocusProfile,
} from '../../utils/interaction';
import { normalizeMapEntityMetadata } from '../../utils/mapMetadata';
import { selectCommercialTreesForScene } from '../../utils/treeLayer';
import { selectRearRoadCompatibleTreesForPresentation } from '../../utils/rearRoadTreeClearance';
import { createUbiretamaRoadPresentationResolver } from '../../utils/ubiretamaRoadPresentation';
import { buildGateNineAccessPresentation } from '../../utils/gateNineRoadPresentation';
import { createExporuralSouthRoadPresentationResolver, withExporuralSouthRoadPresentation } from '../../utils/exporuralSouthRoadPresentation';
import { withPavilion12TreeGroundSupport } from '../../data/pavilion12FrontTrees';
import { CHOPP_TRUCK_SITE, resolveChoppTruckTransform } from '../../utils/choppTruck';
import {
  buildElectricalSceneLayout,
  selectCommercialElectricalInfrastructureForScene,
  type ParkGrid,
} from "../../utils/electricalInfrastructure";
import { useMapFeatures } from '../../preferences/mapPreferences';
import {
  type CommercialHydrologicalNode,
  type CommercialHydrologicalPipeSegment,
} from '../../data/hydrologicalInfrastructure';
import {
  ARENA_FRONT_LAYOUT,
  shouldRenderArenaAccess,
  shouldRenderArenaCourts,
  shouldRenderArenaStructures,
} from '../../data/parkEnvironment';
import {
  NATIONS_DISTRICT_REQUIRED_IDENTIFIERS,
  isNationsDistrictPresentationSurface,
  shouldRenderNationsDistrict,
} from '../../data/nationsDistrict';
import { withGateFourDistrictPresentationEntities } from '../../data/gateFourDistrict';
import { COMMERCIAL_MAP_ENVIRONMENT_CONFIG } from '../../data/commercialMapEnvironment';
import {
  OPEN_GROUND_PRESENTATION_HEIGHT,
  openGroundTextureBundleForEntity,
  resolveOpenGroundProfile,
} from './openGroundTextures';
import {
  resolveStrategicLandmarkKind,
  strategicLandmarkBounds,
  strategicLandmarkFacingRadians,
  strategicLandmarkFocusDirection,
  strategicLandmarkSupportsInterior,
  strategicLandmarkVisualHeight,
} from '../../utils/landmarks';
import { createCommercialPavilionLayout, COMMERCIAL_PAVILION_DEFINITIONS } from '../../utils/commercialPavilions';
import { pavilionArchitectureHeight } from '../../utils/pavilionArchitectureLayout';
import {
  isExporuralSteakhousePresentationAvailable,
  isExporuralSteakhouseRestroomAnnex,
  resolveExporuralSteakhousePresentationExtent,
  resolveExporuralSteakhouseRestroomPresentationLift,
} from '../../utils/exporuralSteakhouse';
import {
  APOLLO_XIV_LAYOUT,
  apolloXivReplicaHeight,
  treeRemainsVisibleWithSelectedApollo,
} from '../../utils/lunarMemorial';
import { LACTALIS_STAGE_LAYOUT, lactalisStagePresentationFootprint } from '../../utils/lactalisStage';
import {
  LUNAR_LAUNCH_TIMELINE,
  lunarLaunchAltitudeAt,
  lunarLaunchPhaseAt,
  rangeProgress,
  lunarLaunchFrameTime,
  sampleLunarLaunchMotion,
  smootherstep,
  type LunarLaunchMotionSample,
} from '../../utils/lunarLaunch';
import {
  requiresSolidRendering,
  RESTROOM_PRESENTATION_LIFT,
  resolveGateAccessMode,
  resolveMarkerPresentationLift,
} from '../../utils/mapPresentation';
import { useContextualMapLabel } from '../../hooks/useContextualMapLabel';
import { InteriorCameraRequestContext, type InteriorCameraRequest } from '../../hooks/useInteriorCameraRequest';
import {
  expandCommercialMapControlAngles,
  prepareOrbitControlsForTransitionHandoff,
  registerCommercialMapNavigationCancellation,
  stabilizeCameraTransitionUp,
  stopCommercialMapOrbitMotion,
} from '../../utils/cameraTransition';
import {
  recordCommercialMapProfiler,
  registerCommercialMapControlsDiagnostics,
  registerCommercialMapRuntimeDiagnostics,
} from '../../utils/runtimeDiagnostics';

import { useCommercialMapStore } from '../../state/useCommercialMapStore';
import { dispatchSalesLotClick } from '../../sales/salesInteraction';
import { useSalesSelectedLotIds, useSalesStore } from '../../sales/useSalesSelection';
import { packagePrincipalsByAnchor, STALLONNE_INCLUDED_LABEL } from '../../utils/commercialPackage';
import { toast } from 'sonner';
import { useSaleInspectionStore } from '../../state/useSaleInspectionStore';
import {
  getRearParkingFocusBounds, rearParkingVisibleInArea, rearParkingLayerPresentation,
  REAR_PARKING_SCENE_SUPPORT_POINTS, REAR_PARKING_GROUND_SUPPORTS, reconcileRearParkingTrees, rearParkingEntityForPresentation,
} from '../../data/rearParking';
import { RearParkingLayer } from './RearParkingLayer';
import { resolveParkingCameraFrame, resolveParkingViewportInsets } from '../../utils/parkingViewport';
import {
  COMMERCIAL_MAP_HYDROLOGICAL_PORTRAIT_DIRECTION,
  COMMERCIAL_MAP_HYDROLOGICAL_PORTRAIT_FIT_PADDING,
  COMMERCIAL_MAP_MANUAL_NAVIGATION_REFIT_SUPPRESSION_MS,
  COMMERCIAL_MAP_MIN_POLAR_ANGLE,
  COMMERCIAL_MAP_RESIZE_REFIT_DEBOUNCE_MS,
  COMMERCIAL_MAP_TOP_DIRECTION,
  isCommercialMapHydrologicalPortraitViewport,
  resolveCommercialMapHydrologicalPortraitTargetShift,
  resolveCommercialMapQualityPixelRatio,
  clampCommercialMapCameraPosition,
  resolveCommercialMapCameraDistanceBounds,
  resolveCommercialMapCameraFarPlane,
  resolveCommercialMapCameraNearPlane,
  shouldSuppressCommercialMapResizeRefit,
  type CommercialMapQualityTier,
} from '../../utils/viewport';
import type { CameraPreset, CommercialLot, MapCalibration, MapEntity } from '../../types';
import { HeadquartersInteriorScene } from './HeadquartersInteriorScene';
import { LivestockPavilionInteriorScene } from './LivestockPavilionInteriorScene';
import { RoadInfrastructure } from './RoadInfrastructure';
import { StrategicLandmarkMesh, StrategicLandmarkSelectionShaderWarmup } from './StrategicLandmarks';
import { CommercialMapInteriorShaderWarmup } from './CommercialMapInteriorShaderWarmup';
import { TechnicalValidationOverlay } from './TechnicalValidationOverlay';
import { useUltraRequest } from '../../state/parkSession';
import { UltraParkBridge } from './UltraParkBridge';
import { CommercialTreeLayer } from './CommercialTreeLayer';
import { createInternalLeafAtlas } from '../../utils/internalTreeVisuals';
import { CommercialElectricalInfrastructureLayer } from './CommercialElectricalInfrastructureLayer';
import { CommercialPavilionInteriorScene } from './CommercialPavilionInteriorScene';
import { MiranteInteriorScene } from './MiranteInteriorScene';
import { ArenaFrontInfrastructure } from './ArenaFrontInfrastructure';
import { NationsDistrict } from './NationsDistrict';
import { CommercialMapEnvironment, SunrisePostProcessing } from './CommercialMapEnvironment';
import { LateralResidentialDistrict } from './LateralResidentialDistrict';
import { EtniasAdjacentSiteLayer } from './EtniasAdjacentSiteLayer';
import { applyInteriorGroundMaterial } from './interiorGroundMaterial';
import { applyParkGroundDetail } from './terrainMaterial';
import { applyParkSurfaceDetail } from './parkSurfaceMaterial';
import { releasePublicParkRenderer } from '../../utils/releasePublicParkRenderer';
import { ExporuralLandscape } from './ExporuralLandscape';
import { applyExporuralTurfMaterial } from './exporuralTurfMaterial';
import { exporuralPavilion5ExteriorLift, isExporuralLandscapeLot } from '../../utils/exporuralLandscape';
import { CommercialMapAdaptiveQualityController } from './CommercialMapAdaptiveQuality';
import { RuntimeFrameDiagnostics } from './CommercialMapRuntimeFrameDiagnostics';
import {
  createInitialCommercialMapQualityState,
  readCommercialMapDeviceCapabilityHints,
} from '../../utils/adaptiveQualityRuntime';
import { createCommercialMapEvents } from './commercialMapEvents';
import { ParkAccessEnvironmentLayer } from './ParkAccessEnvironmentLayer';

import { RegionalHighwayNetwork } from './RegionalHighwayNetwork';
import { GateNineCommunicationTower } from './GateNineCommunicationTower';
import { RearParkEnvironmentLayer } from './RearParkEnvironmentLayer';
import { CommercialSiteEnvironmentLayer } from './CommercialSiteEnvironmentLayer';
import { QuadrasABEnvironmentLayer } from './QuadrasABEnvironmentLayer';
import { RestaurantFrontageLayer } from './RestaurantFrontageLayer';
import { rearRoadLayerPresentation } from '../../utils/commercialLayerPresentation';
import {
  REAR_ROAD_SCENE_SUPPORT_POINTS,
  REAR_GATE_5_PRESENTATION,
  REPLACED_OFFICIAL_ROAD_IDENTIFIERS,
  rearContextualLabelAnchorForOfficialOwner,
  rearContextualLabelForOfficialOwner,
  rearRoadFocusBoundsForOfficialOwner,
} from '../../data/rearParkRoadNetwork';
import { rearRoadTerrainElevationAt } from '../../utils/rearRoadNetwork';
import {
  ParkAccessInfrastructure,
  type ParkAccessInfrastructureScope,
} from './ParkAccessInfrastructure';
import { selectParkAccessCompatibleTreesForPresentation } from '../../data/parkAccessEnvironment';
import { PARK_ACCESS_SPATIAL_PLAN } from '../../data/parkAccessSpatialPlan';
import {
  COMMERCIAL_MAP_SEGMENT_IDS,
  buildCommercialMapSegmentIndex,
  foodPointsByStructure,
  getCommercialMapSegment,
  isSegmentTintClassification,
  type CommercialMapSegmentDefinition,
  type CommercialMapSegmentId,
} from '../../data/commercialMapSegments';
import {
  buildCommercialPavilionModuleVisualStateIndex,
  type CommercialPavilionModuleVisualState,
} from '../../utils/pavilionModuleCommercial';

// Never import the exclusion audit or debug textures in the production bundle.
const TerritoryQa = commercialMapDiagnosticsEnabled ? lazy(async () => ({ default: (await import('../../diagnostics/TerritoryQa')).TerritoryQa })) : null;
const LateralDistrictQaScene = commercialMapDiagnosticsEnabled
  ? lazy(async () => ({ default: (await import('../../diagnostics/LateralDistrictQa')).LateralDistrictQaScene }))
  : null;
const RearRoadValidationOverlay = import.meta.env.DEV
  ? lazy(async () => ({ default: (await import('./RearRoadValidationOverlay')).RearRoadValidationOverlay }))
  : null;
const QuadrasABValidationOverlay = import.meta.env.DEV
  ? lazy(async () => ({ default: (await import('./QuadrasABValidationOverlay')).QuadrasABValidationOverlay }))
  : null;
const CommercialHydrologicalInfrastructureLayer = lazy(async () => ({
  default: (await import('./CommercialHydrologicalInfrastructureLayer')).CommercialHydrologicalInfrastructureLayer,
}));
const NightLightingLayer = lazy(() => import('./NightLightingLayer').then(module => ({ default: module.NightLightingLayer })));
const CommercialMapRainLayer = lazy(() => import('./CommercialMapRainLayer'));
const VisitMode = lazy(() => import('../../visit/VisitMode'));

class VisitFeatureBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: Error) {
    console.error('Visit mode failed', error);
    useVisitStore.setState({ error: 'Não foi possível preparar a visita. Saia e tente novamente.', phase: 'active' });
  }
  override render() { return this.state.failed ? null : this.props.children; }
}

function DeferredPhysicsPreload() {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    markCommercialMapStage('physics-preparation:start');
    void preloadBumperPhysics().then(
      () => settleSceneMilestone(canvas, 'physics-preparation:end'),
      () => settleSceneMilestone(canvas, 'physics-preparation:end', undefined, true),
    );
  }, [canvas]);
  return null;
}

interface CommercialMapCanvasProps {
  /** External still view supplies its own camera and accessible food-point controls. */
  fixedOverview?: boolean;
  replay?: ReplaySession | null;
  timelineViewReader?: TimelineViewReader;
  entities: MapEntity[];
  parkingOwnerEntities?: readonly MapEntity[];
  siteEnvironmentEntities?: readonly MapEntity[];
  lots: CommercialLot[];
  calibration: MapCalibration | null;
  matchingEntityIds: ReadonlySet<string>;
  filtersActive: boolean;
  /** Deferred presentation snapshot. CameraRig subscribes to live navigation. */
  sceneSegmentId?: CommercialMapSegmentId | null;
  sceneInteriorEntityId?: string | null;
  parkInterior?: { entities: MapEntity[]; lots: CommercialLot[]; policy: PublicExternalScenePolicy };
  isolatedArea?: CommercialMapSegmentId | null;
  segmentOverride?: CommercialMapSegmentDefinition | null;
  /**
   * Consulta pública: o cenário é o parque inteiro, mas somente estas
   * entidades podem ser inspecionadas (clique, toque, hover, cursor, teclado).
   * Ausente em mapa administrativo, comissões e vendas.
   */
  interactiveEntityIds?: ReadonlySet<string> | null;
  enterablePavilionIds?: ReadonlySet<string>;
  /** Consulta pública: entidades que definem o enquadramento inicial. */
  publicFocusEntityIds?: ReadonlySet<string> | null;
  publicScenePolicy?: PublicExternalScenePolicy | null;
  publicViewer?: boolean;
  /** Mounted inside the native scene once the selected public floor plan has a camera. */
  publicParkOverlay?: (layout?: PublicMapLabelLayout) => React.ReactNode;
  /** Scene-local objects, without mounting the commercial application or its side effects. */
  parkObjects?: React.ReactNode;
  parkGrid?: ParkGrid;
  publicCompanyGroups?: readonly PublicSoldCompanyGroupInput[];
  publicLotNumberInventory?: Pick<PublicMapInventory, 'entities' | 'lots'>;
  publicCompanyFocus?: PublicCompanyFocus | null;
  initialPublicView?: PublicNavigation | null;
  technicalValidationAllowed?: boolean;
  christmasEnabled?: boolean;
  active?: boolean;
  /** Opaque dashboard/workspace coverage; never discards spatial resources. */
  presentationVisible?: boolean;
}

interface PublicCompanyFocus {
  requestId: number;
  entityIds: readonly string[];
}

interface CommercialMapSceneProps extends CommercialMapCanvasProps {
  renderQualityTier?: CommercialMapQualityTier;
}

class SceneAssetBoundary extends Component<{
  children: ReactNode;
  resetKey: string;
}, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    if (commercialMapDiagnosticsEnabled) {
      console.warn('[CommercialMap] optional scene asset failed; keeping the active map', error, info);
    }
  }

  override componentDidUpdate(previous: Readonly<{ children: ReactNode; resetKey: string }>) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface SceneExtent {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  width: number;
  depth: number;
  centerX: number;
  centerZ: number;
  maxHeight: number;
  diagonal: number;
}



const NO_RAYCAST = () => undefined;
const CONTEXTUAL_LABEL_POINT = new THREE.Vector3();
/** Keeps the single contextual label anchored, but never clipped by the viewport edges. */
function calculateContextualLabelPosition(
  object: THREE.Object3D,
  camera: THREE.Camera,
  size: { width: number; height: number },
): [number, number] {
  CONTEXTUAL_LABEL_POINT.setFromMatrixPosition(object.matrixWorld).project(camera);
  const x = CONTEXTUAL_LABEL_POINT.x * size.width / 2 + size.width / 2;
  const y = -CONTEXTUAL_LABEL_POINT.y * size.height / 2 + size.height / 2;
  const horizontalMargin = Math.min(112, size.width * 0.26);
  return [
    THREE.MathUtils.clamp(x, horizontalMargin, size.width - horizontalMargin),
    THREE.MathUtils.clamp(y, 46, size.height - 12),
  ];
}

function calculateGastronomyLabelPosition(
  object: THREE.Object3D,
  camera: THREE.Camera,
  size: { width: number; height: number },
): [number, number] {
  const [x, y] = calculateContextualLabelPosition(object, camera, size);
  return [x, Math.min(y, size.height - 60)];
}

const PRECISE_HOVER_CAPABLE = typeof window === 'undefined'
  || !window.matchMedia
  || window.matchMedia('(any-hover: hover) and (any-pointer: fine)').matches;
const MAP_BACKGROUND_COLOR = new THREE.Color('#dfe8de');
const AREA_NUMBER = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const STATUS_MARK_LONG_RATIO = 0.34;
const STATUS_MARK_SHORT_RATIO = 0.09;
const GATE_3 = PARK_ACCESS_SPATIAL_PLAN.gates.gate3;
const DETAILED_PARK_ACCESS_GATE_HIT_AREAS = new Map<string, {
  width: number;
  depth: number;
  height: number;
  rotationRadians: number;
}>(
  Object.values(PARK_ACCESS_SPATIAL_PLAN.gates).map((gate) => [
    gate.officialEntityIdentifier,
    {
      width: gate.width * (gate === GATE_3 ? 1 : 1.08),
      depth: gate.depth * (gate === GATE_3 ? 1 : 1.7),
      height: gate === GATE_3 ? .70 : 1.35,
      rotationRadians: gate === GATE_3 ? GATE_3.facadeRotationRadians : Math.PI / 2 - gate.approachHeadingRadians,
    },
  ]),
);
const PARK_ACCESS_SURFACE_OWNER_IDENTIFIERS = [
  'AV-BENVENUTO-CONTI',
  'AV-TUPARENDI',
  'CALCADA-ARVOREDO',
] as const;
const EXPORURAL_PARK_ACCESS_SURFACE_OWNER_IDENTIFIERS = [
  'RUA-JOHAN-MULLER',
  'RUA-GUSTAVO-BESSEL',
] as const;
const PARK_ACCESS_ARCHITECTURE_OWNER_IDENTIFIERS = ['A1', 'A2', 'A3'] as const;
const PARK_ACCESS_DETAILED_ROAD_SURFACE_IDENTIFIERS = ['AV-BENVENUTO-CONTI', 'AV-TUPARENDI'] as const;
const PARK_ACCESS_SCENE_SUPPORT_POINTS = [
  ...PARK_ACCESS_SPATIAL_PLAN.roadSurfaces.flatMap((surface) => (
    surface.polygon.map((position) => ({ position }))
  )),
  ...PARK_ACCESS_SPATIAL_PLAN.roundabouts.flatMap((roundabout) => {
    const [x, z] = roundabout.center;
    const radius = roundabout.outerRadius;
    return [
      { position: [x - radius, z] as const },
      { position: [x + radius, z] as const },
      { position: [x, z - radius] as const },
      { position: [x, z + radius] as const },
    ];
  }),
] as const;

function parkAccessVisibleInArea(isolatedArea?: string | null) {
  return !isolatedArea || isolatedArea === COMMERCIAL_MAP_SEGMENT_IDS.industry;
}

function parkAccessInfrastructureScopeForArea(
  isolatedArea?: string | null,
): ParkAccessInfrastructureScope | null {
  if (!isolatedArea || isolatedArea === COMMERCIAL_MAP_SEGMENT_IDS.industry) return 'all';
  if (isolatedArea === COMMERCIAL_MAP_SEGMENT_IDS.exporural) return 'exporural';
  return null;
}

function createGateArrowGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.09, 0.28);
  shape.lineTo(0.09, 0.28);
  shape.lineTo(0.09, -0.04);
  shape.lineTo(0.24, -0.04);
  shape.lineTo(0, -0.32);
  shape.lineTo(-0.24, -0.04);
  shape.lineTo(-0.09, -0.04);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape, 1);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

function createRestroomIconGeometry() {
  const shapes: THREE.Shape[] = [];
  [-0.16, 0.16].forEach((x, index) => {
    const head = new THREE.Shape();
    head.absarc(x, -0.13, 0.072, 0, Math.PI * 2, false);
    shapes.push(head);

    const body = new THREE.Shape();
    const halfWidth = index === 0 ? 0.055 : 0.07;
    body.moveTo(x - halfWidth, -0.02);
    body.lineTo(x + halfWidth, -0.02);
    body.lineTo(x + halfWidth, 0.21);
    body.lineTo(x - halfWidth, 0.21);
    body.closePath();
    shapes.push(body);
  });
  const geometry = new THREE.ShapeGeometry(shapes, 6);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

const SHARED_GATE_ARROW_GEOMETRY = createGateArrowGeometry();
const SHARED_RESTROOM_ICON_GEOMETRY = createRestroomIconGeometry();
const SHARED_WHITE_ICON_MATERIAL = new THREE.MeshBasicMaterial({
  color: '#f8fbff',
  depthWrite: true,
  toneMapped: false,
});
const SHARED_RESTROOM_POLE_GEOMETRY = new THREE.CylinderGeometry(
  0.038,
  0.05,
  RESTROOM_PRESENTATION_LIFT,
  8,
);
const SHARED_RESTROOM_POLE_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#15557c',
  roughness: 0.76,
  metalness: 0.04,
});
const OPEN_GROUND_NORMAL_SCALE = new THREE.Vector2(0.22, 0.22);
// PCFShadowMap honours shadow.radius (PCFSoftShadowMap silently ignores it), so
// the sunrise can soften/sharpen the penumbra and the map can pick a per-size
// texel radius. R3F re-applies this object on every configure(), which is why
// it is not set imperatively in onCreated.
const COMMERCIAL_MAP_SHADOW_MAP_CONFIG = Object.freeze({ type: THREE.PCFShadowMap });
// The public park has a static sun. Filter between texels on capable
// desktops, without allocating a shadow atlas on phones or area links.
const STATIC_PARK_SHADOWS = Object.freeze({ type: THREE.PCFSoftShadowMap });

function entityExteriorHeight(entity: MapEntity, pavilion5ExteriorLift = 0) {
  if (entity.publicIdentifier === 'B8') {
    const layout = createCommercialPavilionLayout(strategicLandmarkBounds(entity), COMMERCIAL_PAVILION_DEFINITIONS.B8);
    return pavilionArchitectureHeight(layout) + pavilion5ExteriorLift;
  }
  return strategicLandmarkVisualHeight(entity) ?? entity.geometry.extrusionHeight;
}

function entityLabelHeight(entity: MapEntity, pavilion5ExteriorLift: number) {
  const classification = entity.classification;
  if (classification === 'ROAD' || classification === 'PEDESTRIAN_PATH' || classification === 'QUADRA') return 0.16;
  return Math.max(
    0.22,
    entityExteriorHeight(entity, pavilion5ExteriorLift) + resolveMarkerPresentationLift(classification) + 0.32,
  );
}

function getSceneExtent(
  entities: MapEntity[],
  supportPoints: readonly { position: readonly [number, number]; height?: number }[] = [],
): SceneExtent {
  const hasSpatialContent = entities.length > 0 || supportPoints.length > 0;
  let minX = hasSpatialContent ? Number.POSITIVE_INFINITY : -MAP_REFERENCE_WIDTH / 2;
  let maxX = hasSpatialContent ? Number.NEGATIVE_INFINITY : MAP_REFERENCE_WIDTH / 2;
  let minZ = hasSpatialContent ? Number.POSITIVE_INFINITY : -MAP_REFERENCE_HEIGHT / 2;
  let maxZ = hasSpatialContent ? Number.NEGATIVE_INFINITY : MAP_REFERENCE_HEIGHT / 2;
  let maxHeight = 1;

  entities.forEach((entity) => {
    const foodPosition = gastronomyPointPosition(entity);
    if (foodPosition) {
      const [x, y, z] = foodPosition;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
      maxHeight = Math.max(maxHeight, y + 1);
      return;
    }
    entity.geometry.coordinates.forEach((ring) => {
      ring.forEach(([x, z]) => {
        if (!Number.isFinite(x) || !Number.isFinite(z)) return;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      });
    });
    maxHeight = Math.max(
      maxHeight,
      entity.geometry.elevation + entityExteriorHeight(entity) + resolveMarkerPresentationLift(entity.classification),
    );
  });

  supportPoints.forEach(({ position: [x, z], height = 0 }) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
    maxHeight = Math.max(maxHeight, height);
  });

  if (![minX, maxX, minZ, maxZ].every(Number.isFinite)) {
    minX = -MAP_REFERENCE_WIDTH / 2;
    maxX = MAP_REFERENCE_WIDTH / 2;
    minZ = -MAP_REFERENCE_HEIGHT / 2;
    maxZ = MAP_REFERENCE_HEIGHT / 2;
  }
  const width = Math.max(4, maxX - minX);
  const depth = Math.max(4, maxZ - minZ);
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    width,
    depth,
    centerX: (minX + maxX) / 2,
    centerZ: (minZ + maxZ) / 2,
    maxHeight,
    diagonal: Math.hypot(width, depth),
  };
}

function getEntityExtent(entity: MapEntity, pavilion5ExteriorLift = 0): SceneExtent {
  if (resolveStrategicLandmarkKind(entity) === 'exporural-restaurant') {
    const officialBounds = strategicLandmarkBounds(entity);
    const presentationExtent = resolveExporuralSteakhousePresentationExtent(officialBounds);
    const minX = officialBounds.centerX + presentationExtent.minX;
    const maxX = officialBounds.centerX + presentationExtent.maxX;
    const minZ = officialBounds.centerZ + presentationExtent.minZ;
    const maxZ = officialBounds.centerZ + presentationExtent.maxZ;
    return {
      minX,
      maxX,
      minZ,
      maxZ,
      width: presentationExtent.width,
      depth: presentationExtent.depth,
      centerX: officialBounds.centerX + presentationExtent.centerOffsetX,
      centerZ: officialBounds.centerZ + presentationExtent.centerOffsetZ,
      maxHeight: presentationExtent.maxHeight,
      diagonal: Math.hypot(presentationExtent.width, presentationExtent.depth),
    };
  }
  const correctedRoadBounds = entity.classification === 'ROAD' || entity.publicIdentifier === 'A5'
    ? rearRoadFocusBoundsForOfficialOwner(entity.publicIdentifier)
    : null;
  const stageBounds = resolveStrategicLandmarkKind(entity) === 'lactalis-cultural-stage'
    ? strategicLandmarkBounds(entity) : null;
  const coordinates = stageBounds
    ? lactalisStagePresentationFootprint(stageBounds.width, stageBounds.depth, [stageBounds.centerX, stageBounds.centerZ])
    : entity.geometry.coordinates.flat();
  const xs = correctedRoadBounds
    ? [correctedRoadBounds.minX, correctedRoadBounds.maxX]
    : coordinates.map(([x]) => x).filter(Number.isFinite);
  const zs = correctedRoadBounds
    ? [correctedRoadBounds.minZ, correctedRoadBounds.maxZ]
    : coordinates.map(([, z]) => z).filter(Number.isFinite);
  const [centroidX, centroidZ] = geometryCentroid(entity.geometry);
  const minX = xs.length ? Math.min(...xs) : centroidX - 1;
  const maxX = xs.length ? Math.max(...xs) : centroidX + 1;
  const minZ = zs.length ? Math.min(...zs) : centroidZ - 1;
  const maxZ = zs.length ? Math.max(...zs) : centroidZ + 1;
  const width = Math.max(1.6, maxX - minX);
  const depth = Math.max(1.6, maxZ - minZ);
  const maxHeight = Math.max(
    0.5,
    entityExteriorHeight(entity, pavilion5ExteriorLift) + resolveMarkerPresentationLift(entity.classification),
  );
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    width,
    depth,
    centerX: (minX + maxX) / 2,
    centerZ: (minZ + maxZ) / 2,
    maxHeight,
    diagonal: Math.hypot(width, depth),
  };
}

function focusProfileForEntity(entity: MapEntity) {
  const profile = selectionFocusProfile(entity.classification);
  const landmark = resolveStrategicLandmarkKind(entity);
  if (landmark === 'soy-restroom' || landmark === 'gate-nine-tanks') {
    return { ...profile, contextRatio: 0.012, fitPadding: 1.18, minDistanceRatio: 0.009, maxDistanceRatio: 0.2, minimumDirectionY: 0.36 };
  }
  if (landmark === 'administrative-center') {
    return { ...profile, contextRatio: 0.055, fitPadding: 1.08, minDistanceRatio: 0.052, maxDistanceRatio: 0.32, minimumDirectionY: 0.32 };
  }
  if (landmark === 'fenasoja-headquarters') {
    return { ...profile, contextRatio: 0.012, fitPadding: 1.1, minDistanceRatio: 0.009, maxDistanceRatio: 0.3, minimumDirectionY: 0.09 };
  }
  if (landmark === 'lactalis-cultural-stage') {
    return { ...profile, contextRatio: 0.03, fitPadding: 1.22, minDistanceRatio: 0.02, maxDistanceRatio: 0.34, minimumDirectionY: LACTALIS_STAGE_LAYOUT.camera.focusMinimumDirectionY };
  }
  if (landmark === 'fenasoja-event-center') {
    return { ...profile, contextRatio: 0.085, fitPadding: 1.32, minDistanceRatio: 0.06, maxDistanceRatio: 0.4, minimumDirectionY: 0.48 };
  }
  if (landmark === 'pavilion-nine') {
    return { ...profile, contextRatio: 0.09, fitPadding: 1.28, minDistanceRatio: 0.065, maxDistanceRatio: 0.42, minimumDirectionY: 0.48 };
  }
  if (landmark === 'crioulos-center') {
    return { ...profile, contextRatio: 0.08, fitPadding: 1.34, minDistanceRatio: 0.06, maxDistanceRatio: 0.4, minimumDirectionY: 0.42 };
  }
  if (landmark === 'gate-four') {
    return { ...profile, contextRatio: 0.07, fitPadding: 1.24, minDistanceRatio: 0.055, maxDistanceRatio: 0.36, minimumDirectionY: 0.4 };
  }
  if (landmark === 'commercial-pavilion') {
    return { ...profile, contextRatio: 0.075, fitPadding: 1.24, minDistanceRatio: 0.06, maxDistanceRatio: 0.4, minimumDirectionY: 0.48 };
  }
  if (landmark === 'livestock-pavilion') {
    return { ...profile, contextRatio: 0.068, fitPadding: 1.08, minDistanceRatio: 0.055, maxDistanceRatio: 0.38, minimumDirectionY: 0.28 };
  }
  if (landmark === 'via-expressa') {
    return { ...profile, contextRatio: 0.05, fitPadding: 1.18, minDistanceRatio: 0.042, maxDistanceRatio: 0.32, minimumDirectionY: 0.36 };
  }
  if (landmark === 'chopp-truck') {
    return { ...profile, contextRatio: 0.022, fitPadding: 1.18, minimumDirectionY: 0.36 };
  }
  if (landmark === 'livestock-tent') {
    return { ...profile, contextRatio: 0.052, fitPadding: 1.2, minDistanceRatio: 0.044, maxDistanceRatio: 0.32, minimumDirectionY: 0.34 };
  }

  if (landmark === 'mirante-pavilion') {
    return { ...profile, contextRatio: 0.075, fitPadding: 1.16, minDistanceRatio: 0.06, maxDistanceRatio: 0.4, minimumDirectionY: 0.3 };
  }
  if (landmark === 'polish-pavilion' || landmark === 'italian-pavilion') {
    return { ...profile, contextRatio: 0.058, fitPadding: 1.18, minDistanceRatio: 0.05, maxDistanceRatio: 0.32, minimumDirectionY: 0.34 };
  }
  if (landmark === 'african-pavilion' || landmark === 'rotary-house') {
    return { ...profile, contextRatio: 0.06, fitPadding: 1.22, minDistanceRatio: 0.05, maxDistanceRatio: 0.34, minimumDirectionY: 0.34 };
  }
  if (landmark === 'nations-square') {
    return { ...profile, contextRatio: 0.22, fitPadding: 1.4, minDistanceRatio: 0.16, maxDistanceRatio: 0.62, minimumDirectionY: 0.86 };
  }
  if (landmark === 'nations-portico') {
    return { ...profile, contextRatio: 0.052, fitPadding: 1.12, minDistanceRatio: 0.045, maxDistanceRatio: 0.3, minimumDirectionY: 0.32 };
  }
  if (landmark === 'german-pavilion') {
    return { ...profile, contextRatio: 0.06, fitPadding: 1.24, minDistanceRatio: 0.05, maxDistanceRatio: 0.34, minimumDirectionY: 0.34 };
  }
  if (landmark === 'fenasoja-restaurant') {
    return { ...profile, contextRatio: 0.085, fitPadding: 1.26, minDistanceRatio: 0.065, maxDistanceRatio: 0.42, minimumDirectionY: 0.36 };
  }
  if (landmark === 'sicredi-arena') {
    return { ...profile, contextRatio: 0.2, fitPadding: 1.24, minDistanceRatio: 0.13, maxDistanceRatio: 0.62, minimumDirectionY: 0.46 };
  }
  return profile;
}

function fitDistanceForDirection(
  extent: Pick<SceneExtent, 'width' | 'depth' | 'maxHeight'>,
  fov: number,
  aspect: number,
  direction: THREE.Vector3,
  padding = 1.1,
  minimumDistance?: number,
  aimHeightAboveGround = 0,
) {
  const verticalFov = THREE.MathUtils.degToRad(fov);
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * Math.max(aspect, 0.35));
  const cameraDirection = direction.clone().normalize();
  const viewDirection = cameraDirection.clone().negate();
  const right = new THREE.Vector3().crossVectors(viewDirection, new THREE.Vector3(0, 1, 0));
  if (right.lengthSq() < 0.0001) right.set(1, 0, 0);
  else right.normalize();
  const up = new THREE.Vector3().crossVectors(right, viewDirection).normalize();
  let distance = 0;

  for (const x of [-extent.width / 2, extent.width / 2]) {
    for (const y of [0, extent.maxHeight]) {
      for (const z of [-extent.depth / 2, extent.depth / 2]) {
        const point = new THREE.Vector3(x, y - aimHeightAboveGround, z);
        const depthOffset = point.dot(cameraDirection);
        const horizontalDistance = depthOffset + Math.abs(point.dot(right)) / Math.tan(horizontalFov / 2);
        const verticalDistance = depthOffset + Math.abs(point.dot(up)) / Math.tan(verticalFov / 2);
        distance = Math.max(distance, horizontalDistance, verticalDistance);
      }
    }
  }

  return Math.max(distance * padding, minimumDistance ?? extent.maxHeight * 3 + 4);
}

function ReferenceUnderlaySurface({
  calibration,
  imageUrl,
  opacity,
}: {
  calibration: MapCalibration | null;
  imageUrl: string;
  opacity: number;
}) {
  const gl = useThree((state) => state.gl);
  const texture = useTexture(imageUrl);

  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
  }, [gl, texture]);

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, -THREE.MathUtils.degToRad(calibration?.imageRotationDegrees ?? 0)]}
      position={[calibration?.imageOffsetX ?? 0, -0.035, calibration?.imageOffsetY ?? 0]}
      scale={[calibration?.imageScaleX ?? 1, calibration?.imageScaleY ?? 1, 1]}
      receiveShadow
      raycast={NO_RAYCAST}
    >
      <planeGeometry args={[MAP_REFERENCE_WIDTH, MAP_REFERENCE_HEIGHT]} />
      <meshBasicMaterial map={texture} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function ReferenceUnderlay({ calibration }: { calibration: MapCalibration | null }) {
  const referenceVisible = useCommercialMapStore((state) => state.referenceVisible);
  const referenceOpacity = useCommercialMapStore((state) => state.referenceOpacity);

  // Keep the text-baked calibration raster out of the loading/rendering path
  // until explicitly requested. Semantic navigation labels own the default view.
  if (!referenceVisible) return null;
  if (calibration?.referenceImagePath && !calibration.referenceImagePath.startsWith('/') && !calibration.referenceImageUrl) return null;
  const imageUrl = calibration?.referenceImageUrl || calibration?.referenceImagePath || OFFICIAL_REFERENCE_IMAGE;
  return (
    <SceneAssetBoundary resetKey={imageUrl}>
      <Suspense fallback={null}>
        <ReferenceUnderlaySurface calibration={calibration} imageUrl={imageUrl} opacity={referenceOpacity} />
      </Suspense>
    </SceneAssetBoundary>
  );
}

function createEntityShape(entity: MapEntity) {
  const outer = withoutClosingPoint(entity.geometry.coordinates[0] ?? []);
  const shape = new THREE.Shape();
  outer.forEach(([x, z], index) => {
    if (index === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  entity.geometry.coordinates.slice(1).forEach((holeRing) => {
    const hole = new THREE.Path();
    withoutClosingPoint(holeRing).forEach(([x, z], index) => {
      if (index === 0) hole.moveTo(x, -z);
      else hole.lineTo(x, -z);
    });
    shape.holes.push(hole);
  });
  return shape;
}

function createEntityGeometry(entity: MapEntity, heightOverride?: number) {
  return measureCommercialMapSync('geometry-preparation', () => createEntityGeometryResource(entity, heightOverride));
}

function createEntityGeometryResource(entity: MapEntity, heightOverride?: number) {
  if (isArenaParking(entity)) return createArenaParkingGeometry(entity, heightOverride ?? 0.06);
  const shape = createEntityShape(entity);
  const classification = String(entity.classification);
  const surface = ['ROAD', 'PEDESTRIAN_PATH', 'GREEN_AREA', 'PARKING', 'WATER', 'QUADRA'].includes(classification);
  const height = heightOverride ?? (surface ? Math.max(0.018, Math.min(entity.geometry.extrusionHeight, 0.08)) : Math.max(0.025, entity.geometry.extrusionHeight));
  // Pavilion footprints follow the official fill exactly. A bevel expands the
  // silhouette beyond that footprint and made neighbouring buildings appear
  // stacked even when their cartographic bounds only touched.
  const bevel = !surface && classification !== 'PAVILION' && height >= 0.35;
  const extruded = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: bevel,
    bevelSegments: bevel ? 2 : 0,
    bevelSize: bevel ? Math.min(0.065, height * 0.05) : 0,
    bevelThickness: bevel ? Math.min(0.065, height * 0.05) : 0,
    curveSegments: 2,
  });
  extruded.rotateX(-Math.PI / 2);
  extruded.computeVertexNormals();
  return extruded;
}

function createHitSurfaceGeometry(entity: MapEntity) {
  const geometry = new THREE.ShapeGeometry(createEntityShape(entity), 2);
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function createFootprintGeometry(entity: MapEntity) {
  const vertices: number[] = [];
  const height = Math.max(0.025, Math.min(entity.geometry.extrusionHeight, 0.08)) + 0.012;
  entity.geometry.coordinates.forEach((sourceRing) => {
    const ring = withoutClosingPoint(sourceRing);
    ring.forEach(([x, z], index) => {
      const [nextX, nextZ] = ring[(index + 1) % ring.length] ?? [x, z];
      vertices.push(x, height, z, nextX, height, nextZ);
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  return geometry;
}

function createRoofOutlineGeometry(entity: MapEntity) {
  const vertices: number[] = [];
  const height = Math.max(0.025, entity.geometry.extrusionHeight) + 0.018;
  entity.geometry.coordinates.forEach((sourceRing) => {
    const ring = withoutClosingPoint(sourceRing);
    ring.forEach(([x, z], index) => {
      const [nextX, nextZ] = ring[(index + 1) % ring.length] ?? [x, z];
      vertices.push(x, height, z, nextX, height, nextZ);
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  return geometry;
}

function quadraLabel(value: string) {
  const normalized = value.trim().replace(/^quadra\s*/i, '');
  return normalized ? `Quadra ${normalized}` : 'Quadra';
}

interface EntityMeshProps {
  entity: MapEntity;
  segment: CommercialMapSegmentDefinition | null;
  selected: boolean;
  hovered: boolean;
  filtersActive: boolean;
  infrastructureMode: boolean;
  nationsDistrictPresentationAvailable: boolean;
  exporuralSteakhousePresentationAvailable: boolean;
  brigadaWingPresentationHeight?: number;
  visitorGatePresentation?: NonNullable<ReturnType<typeof visitorGateProfile>>;
  exporuralRestroomEntityId?: string;
  reducedTruckGraphics?: boolean;
  pavilionExteriorLift?: number;
  reducedPavilionGraphics?: boolean;
  suspendParkExperience?: boolean;
  isMatch: boolean;
  layerOpacity: number;
  sceneCenter: readonly [number, number];
  sceneDiagonal: number;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onFocus: () => void;
  onEnterInterior: (id: string) => void;
  onCursor: (cursor: 'grab' | 'grabbing' | 'pointer') => void;
  moduleStateById?: ReadonlyMap<string, CommercialPavilionModuleVisualState>;
}

const GenericEntityMesh = memo(function GenericEntityMesh({
  entity,
  segment,
  selected,
  hovered,
  filtersActive,
  infrastructureMode,
  nationsDistrictPresentationAvailable,
  exporuralSteakhousePresentationAvailable,
  brigadaWingPresentationHeight,
  visitorGatePresentation,
  isMatch,
  layerOpacity,
  sceneCenter,
  onSelect,
  onHover,
  onFocus,
  onCursor,
}: EntityMeshProps) {
  const parkStore = useParkStore();
  const classification = entity.classification;
  const naturalParking = isArenaParking(entity);
  const isRoad = classification === 'ROAD';
  const isQuadra = classification === 'QUADRA' || entity.metadata.renderMode === 'outline';
  const isPavilion = classification === 'PAVILION';
  const isGate = classification === 'GATE';
  const isRearGate5 = isGate && entity.publicIdentifier === 'A5';
  const grilleGate = isGate && isVisitorGrilleGate(entity.publicIdentifier) ? entity.publicIdentifier : null;
  const grilleProfile = grilleGate ? (visitorGatePresentation ?? visitorGateProfile(grilleGate)) : null;
  const detailedParkAccessHitArea = isGate
    ? DETAILED_PARK_ACCESS_GATE_HIT_AREAS.get(entity.publicIdentifier)
    : undefined;
  const usesDetailedParkAccessArchitecture = Boolean(detailedParkAccessHitArea);
  const isNationsPresentationSurface = nationsDistrictPresentationAvailable
    && isNationsDistrictPresentationSurface(entity);
  const isRestroom = classification === 'RESTROOM' || classification === 'CHEMICAL_RESTROOM';
  const usesExporuralSteakhouseAnnexPresentation = exporuralSteakhousePresentationAvailable
    && isRestroom
    && isExporuralSteakhouseRestroomAnnex(entity);
  const usesBrigadaWingPresentation = entity.publicIdentifier === 'B19' && brigadaWingPresentationHeight !== undefined;
  const isFlat = entity.geometry.extrusionHeight < 0.3 || isRoad || isQuadra || isNationsPresentationSurface;
  const isInteractive = isSelectableMapClassification(entity.classification);
  const solidRendering = requiresSolidRendering(entity.classification);
  // Presentation-only ground dressing for the large open fields (motor home
  // and test drive). The official geometry and support elevations are
  // untouched: only the rendered slab and its material change.
  const openGroundProfile = useMemo(
    () => resolveOpenGroundProfile(entity.publicIdentifier),
    [entity.publicIdentifier],
  );
  const renderer = useThree((state) => state.gl);
  const maxAnisotropy = openGroundProfile ? renderer.capabilities.getMaxAnisotropy() : 1;
  const openGroundTextures = useMemo(
    () => (openGroundProfile && !naturalParking && openGroundProfile.surface !== 'grass' ? openGroundTextureBundleForEntity(openGroundProfile, maxAnisotropy) : null),
    [maxAnisotropy, naturalParking, openGroundProfile],
  );
  const openGroundMaterialRef = useRef<THREE.MeshStandardMaterial>(null);
  const openGroundReducedGraphics = COMMERCIAL_MAP_CANONICAL_CONTENT.reducedGraphics;
  useLayoutEffect(() => {
    // Presentation only: the large open fields share the park-scale terrain
    // fBm so they never read as one flat tile next to the environment ground.
    if (!openGroundMaterialRef.current) return;
    if (openGroundProfile?.surface === 'grass' || classification === 'GREEN_AREA') {
      applyInteriorGroundMaterial(openGroundMaterialRef.current);
      return;
    }
    if (openGroundProfile) {
      applyParkGroundDetail(openGroundMaterialRef.current, openGroundReducedGraphics);
      return;
    }
    if (classification === 'PARKING' || classification === 'PEDESTRIAN_PATH') {
      applyParkSurfaceDetail(
        openGroundMaterialRef.current,
        classification === 'PEDESTRIAN_PATH' ? 'concrete' : 'asphalt',
        openGroundReducedGraphics,
      );
      return;
    }
    if (!isFlat) {
      applyParkSurfaceDetail(openGroundMaterialRef.current, 'volume', openGroundReducedGraphics);
    }
  }, [classification, isFlat, openGroundProfile, openGroundReducedGraphics, openGroundTextures]);

  const geometry = useMemo(
    () => isQuadra || isGate || isNationsPresentationSurface
      ? null
      : createEntityGeometry(
        entity,
        usesBrigadaWingPresentation ? brigadaWingPresentationHeight : openGroundProfile
          ? openGroundProfile.presentationHeight ?? OPEN_GROUND_PRESENTATION_HEIGHT
          : undefined,
      ),
    [brigadaWingPresentationHeight, entity, isGate, isNationsPresentationSurface, isQuadra, openGroundProfile, usesBrigadaWingPresentation],
  );
  const hitSurface = useMemo(
    () => isQuadra || isNationsPresentationSurface ? createHitSurfaceGeometry(entity) : null,
    [entity, isNationsPresentationSurface, isQuadra],
  );
  const edges = useMemo(() => geometry && !isRoad && !isPavilion ? new THREE.EdgesGeometry(geometry, 28) : null, [geometry, isPavilion, isRoad]);
  const roofOutline = useMemo(() => isPavilion ? createRoofOutlineGeometry(entity) : null, [entity, isPavilion]);
  const footprint = useMemo(
    () => isRoad || isQuadra || isNationsPresentationSurface ? createFootprintGeometry(entity) : null,
    [entity, isNationsPresentationSurface, isQuadra, isRoad],
  );
  const markerCenter = useMemo(() => isRearGate5
    ? REAR_GATE_5_PRESENTATION.center
    : entity.publicIdentifier === GATE_3.officialEntityIdentifier
      ? GATE_3.roofCenter
      : geometryCentroid(entity.geometry), [entity.geometry, entity.publicIdentifier, isRearGate5]);
  const gateRotation = useMemo(() => grilleGate ? 0 : isRearGate5 ? REAR_GATE_5_PRESENTATION.rotation : Math.atan2(
    sceneCenter[0] - markerCenter[0],
    sceneCenter[1] - markerCenter[1],
  ), [grilleGate, isRearGate5, markerCenter, sceneCenter]);
  const gateAccessMode = useMemo(() => resolveGateAccessMode(entity.name), [entity.name]);
  const baseColor = openGroundProfile
    ? openGroundProfile.baseColor
    : segment && isSegmentTintClassification(entity.classification)
      ? segment.palette.surface
      : CLASSIFICATION_COLORS[entity.classification] ?? '#78907d';
  const matched = Boolean(filtersActive && isMatch);
  const filterStrength = infrastructureMode
    ? 0.26
    : filtersActive && !isMatch && !selected
      ? 0.42
      : 1;
  const visualOpacity = selected ? Math.max(0.94, layerOpacity) : layerOpacity * filterStrength;
  const presentationLift = resolveExporuralSteakhouseRestroomPresentationLift(
    usesExporuralSteakhouseAnnexPresentation,
    resolveMarkerPresentationLift(classification),
  );
  // Large textured ground fields must remain below their circulation ribbons
  // even while selected. Selection is already conveyed by emissive tint and
  // outline; lifting the whole slab made it overtake roads at oblique angles.
  const selectedLift = selected
    ? openGroundProfile || usesBrigadaWingPresentation || grilleGate ? 0 : isFlat ? 0.055 : 0.11
    : 0;
  const displayColor = useMemo(() => {
    if (!solidRendering || selected) return baseColor;
    const strength = THREE.MathUtils.clamp(layerOpacity * filterStrength, 0, 1);
    return `#${new THREE.Color(baseColor).lerp(MAP_BACKGROUND_COLOR, (1 - strength) * 0.82).getHexString()}`;
  }, [baseColor, filterStrength, layerOpacity, selected, solidRendering]);
  const gateBaseColor = infrastructureMode
    ? '#607b7b'
    : selected
      ? '#e7bd37'
      : hovered
        ? '#256b43'
        : '#174c31';
  const gateAccentColor = infrastructureMode
    ? '#a7b9b5'
    : selected
      ? '#174c31'
      : '#e9c84b';
  const outlineGeometry = naturalParking
    ? selected || hovered ? edges : null
    : usesExporuralSteakhouseAnnexPresentation || usesBrigadaWingPresentation
    ? selected || hovered ? edges : null
    : isNationsPresentationSurface
      ? selected || hovered ? footprint : null
      : isPavilion ? roofOutline : isRoad || isQuadra ? footprint : edges;
  const outlineColor = selected
    ? '#fff1a8'
    : hovered && isInteractive
      ? '#f0d36a'
      : isQuadra
        ? segment?.palette.edge ?? '#3f7b4d'
        : isRoad
          ? '#7c857f'
          : isPavilion
            ? segment?.palette.edge ?? '#21313a'
            : '#1f3327';
  const displayOutlineColor = useMemo(() => {
    if (!solidRendering || selected || hovered) return outlineColor;
    const strength = THREE.MathUtils.clamp(layerOpacity * filterStrength, 0, 1);
    return `#${new THREE.Color(outlineColor).lerp(MAP_BACKGROUND_COLOR, (1 - strength) * 0.82).getHexString()}`;
  }, [filterStrength, hovered, layerOpacity, outlineColor, selected, solidRendering]);
  useEffect(() => () => {
    geometry?.dispose();
    hitSurface?.dispose();
    edges?.dispose();
    roofOutline?.dispose();
    footprint?.dispose();
    openGroundTextures?.dispose();
  }, [edges, footprint, geometry, hitSurface, openGroundTextures, roofOutline]);

  const interactionProps = isInteractive ? {
    onClick: (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation();
      if (!isMapSelectionClick(event.delta, event.nativeEvent)) return;
      onSelect(entity.id);
    },
    onDoubleClick: (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation();
      if (!isMapSelectionClick(event.delta, event.nativeEvent)) return;
      onSelect(entity.id);
      onFocus();
    },
    ...(PRECISE_HOVER_CAPABLE ? {
      onPointerOver: (event: ThreeEvent<PointerEvent>) => {
        event.stopPropagation();
                if (parkStore.getState().cameraNavigating) return;
        onCursor('pointer');
        onHover(entity.id);
      },
      onPointerOut: () => {
                onCursor(
                  parkStore.getState().cameraNavigating ? "grabbing" : "grab",
                );
        onHover(null);
      },
    } : {}),
  } : { raycast: NO_RAYCAST };

  return (
    <group
      position={[0, isRearGate5
        ? REAR_GATE_5_PRESENTATION.baseElevation + rearRoadTerrainElevationAt(markerCenter[0], markerCenter[1])
        : entity.geometry.elevation + selectedLift + presentationLift, 0]}
      visible={!solidRendering || selected || layerOpacity > 0.015}
    >
      {!isQuadra && !isGate && !isNationsPresentationSurface && (
        <mesh
          geometry={geometry!}
          castShadow={!usesExporuralSteakhouseAnnexPresentation && !usesBrigadaWingPresentation
            && !isFlat
            && (solidRendering || visualOpacity > 0.45)}
          receiveShadow={!usesExporuralSteakhouseAnnexPresentation && !usesBrigadaWingPresentation}
          {...interactionProps}
        >
          {usesExporuralSteakhouseAnnexPresentation || usesBrigadaWingPresentation || naturalParking ? (
            // Natural parking is a semantic/picking area over the continuous
            // environment ground. A second coloured top made false cadastral
            // tiles and seams beside the Etnias. Keep the same ID, road-cut
            // hit geometry and selected outline, with one visual terrain owner.
            <meshBasicMaterial visible={false} />
          ) : (
            <meshStandardMaterial
              ref={openGroundMaterialRef}
              color={displayColor}
              map={openGroundTextures?.map}
              normalMap={openGroundTextures?.normalMap}
              normalScale={openGroundTextures ? OPEN_GROUND_NORMAL_SCALE : undefined}
              roughnessMap={openGroundTextures?.roughnessMap}
              roughness={openGroundProfile ? openGroundProfile.roughness : isPavilion ? 0.82 : classification === 'PARKING' ? 0.94 : isFlat ? 0.9 : 0.72}
              metalness={0}
              transparent={!solidRendering && visualOpacity < 0.995}
              opacity={solidRendering ? 1 : visualOpacity}
              depthTest
              depthWrite={solidRendering || visualOpacity > 0.42}
              emissive={selected || hovered || matched ? (openGroundProfile ? '#e7d489' : baseColor) : '#000000'}
              emissiveIntensity={selected ? 0.13 : hovered ? 0.055 : matched ? 0.03 : 0}
              flatShading={isPavilion}
              polygonOffset
              polygonOffsetFactor={openGroundProfile ? 2 : isFlat ? -2 : 0}
              polygonOffsetUnits={openGroundProfile ? 2 : isFlat ? -2 : 0}
            />
          )}

        </mesh>
      )}

      {isGate && (
        <group position={[markerCenter[0], 0, markerCenter[1]]} rotation={[0, gateRotation, 0]}>
          {grilleProfile ? (
            <mesh position={[grilleProfile.centerX, grilleProfile.height / 2, grilleProfile.width / 4 - 0.015]} {...interactionProps}>
              <boxGeometry args={[grilleProfile.width + 0.18, grilleProfile.height + 0.08, grilleProfile.width / 2 + 0.16]} />
              <meshBasicMaterial visible={false} />
            </mesh>
          ) : detailedParkAccessHitArea ? (
            <mesh
              position={[0, detailedParkAccessHitArea.height / 2, 0]}
              rotation={[0, detailedParkAccessHitArea.rotationRadians - gateRotation, 0]}
              {...interactionProps}
            >
              <boxGeometry args={[
                detailedParkAccessHitArea.width,
                detailedParkAccessHitArea.height,
                detailedParkAccessHitArea.depth,
              ]} />
              <meshBasicMaterial visible={false} />
            </mesh>
          ) : (
            <mesh position={[0, 0.55, 0]} {...interactionProps}>
              <cylinderGeometry args={[0.72, 0.72, 1.18, 10]} />
              <meshBasicMaterial visible={false} />
            </mesh>
          )}
          {grilleGate ? <VisitorGateGrille identifier={grilleGate} profile={grilleProfile!} reducedGraphics={openGroundReducedGraphics} /> : isRearGate5 ? (
            <group name="gate-5-physical-access">
              {[-1, 1].map((side) => (
                <mesh key={side} position={[side * (REAR_GATE_5_PRESENTATION.clearWidth / 2 + 0.055), 0.44, 0]}
                  raycast={NO_RAYCAST} castShadow receiveShadow>
                  <boxGeometry args={[0.11, 0.88, 0.16]} />
                  <meshStandardMaterial color={gateBaseColor} roughness={0.74} />
                </mesh>
              ))}
              <mesh position={[0, REAR_GATE_5_PRESENTATION.clearHeight + 0.06, 0]}
                raycast={NO_RAYCAST} castShadow>
                <boxGeometry args={[REAR_GATE_5_PRESENTATION.clearWidth + 0.22, 0.12, 0.18]} />
                <meshStandardMaterial color={gateAccentColor} roughness={0.7} metalness={0.03} />
              </mesh>
              {/* Cancela amarela atravessando a pista, como no trevo de referência. */}
              <mesh position={[0, 0.46, 0.06]} raycast={NO_RAYCAST} castShadow>
                <boxGeometry args={[REAR_GATE_5_PRESENTATION.clearWidth, 0.09, 0.07]} />
                <meshStandardMaterial color="#e8b422" roughness={0.55} metalness={0.08} />
              </mesh>
            </group>

          ) : <group visible={!usesDetailedParkAccessArchitecture}>
            <mesh position={[0, 0.035, 0]} raycast={NO_RAYCAST} receiveShadow>
              <cylinderGeometry args={[0.66, 0.72, 0.07, 10]} />
              <meshStandardMaterial color={gateAccentColor} roughness={0.78} metalness={0.04} />
            </mesh>
            <mesh position={[0, 0.14, 0]} raycast={NO_RAYCAST} castShadow receiveShadow>
              <cylinderGeometry args={[0.59, 0.63, 0.2, 10]} />
              <meshStandardMaterial color={gateBaseColor} roughness={0.72} metalness={0.02} />
            </mesh>
            {gateAccessMode === 'bidirectional' ? (
              <>
                <mesh
                  geometry={SHARED_GATE_ARROW_GEOMETRY}
                  material={SHARED_WHITE_ICON_MATERIAL}
                  position={[-0.18, 0.252, 0]}
                  scale={[0.72, 0.72, 0.72]}
                  raycast={NO_RAYCAST}
                  dispose={null}
                />
                <mesh
                  geometry={SHARED_GATE_ARROW_GEOMETRY}
                  material={SHARED_WHITE_ICON_MATERIAL}
                  position={[0.18, 0.253, 0]}
                  rotation={[0, Math.PI, 0]}
                  scale={[0.72, 0.72, 0.72]}
                  raycast={NO_RAYCAST}
                  dispose={null}
                />
              </>
            ) : (
              <mesh
                geometry={SHARED_GATE_ARROW_GEOMETRY}
                material={SHARED_WHITE_ICON_MATERIAL}
                position={[0, 0.252, 0]}
                rotation={[0, gateAccessMode === 'exit' ? Math.PI : 0, 0]}
                raycast={NO_RAYCAST}
                dispose={null}
              />
            )}
            <mesh position={[-0.42, 0.59, 0.08]} raycast={NO_RAYCAST} castShadow>
              <boxGeometry args={[0.13, 0.72, 0.13]} />
              <meshStandardMaterial color={gateBaseColor} roughness={0.74} />
            </mesh>
            <mesh position={[0.42, 0.59, 0.08]} raycast={NO_RAYCAST} castShadow>
              <boxGeometry args={[0.13, 0.72, 0.13]} />
              <meshStandardMaterial color={gateBaseColor} roughness={0.74} />
            </mesh>
            <mesh position={[0, 0.94, 0.08]} raycast={NO_RAYCAST} castShadow>
              <boxGeometry args={[0.97, 0.16, 0.17]} />
              <meshStandardMaterial color={gateAccentColor} roughness={0.7} metalness={0.03} />
            </mesh>
          </group>}
        </group>
      )}

      {(isQuadra || isNationsPresentationSurface) && hitSurface && (
        <mesh geometry={hitSurface} position={[0, 0.003, 0]} {...interactionProps}>
          <meshBasicMaterial visible={false} />
        </mesh>
      )}

      {outlineGeometry && (
        <lineSegments
          geometry={outlineGeometry}
          position={[0, isRoad || isQuadra || isNationsPresentationSurface ? 0.004 : isPavilion ? 0 : 0.012, 0]}
          raycast={NO_RAYCAST}
          renderOrder={selected ? 4 : solidRendering ? 2 : 1}
        >
          <lineBasicMaterial
            color={displayOutlineColor}
            transparent={!solidRendering}
            opacity={solidRendering ? 1 : selected ? 1 : Math.min(isQuadra ? 0.82 : isRoad ? 0.42 : 0.72, visualOpacity)}
            depthTest
            depthWrite={solidRendering}
            toneMapped={false}
          />
        </lineSegments>
      )}

      {isRestroom && !usesExporuralSteakhouseAnnexPresentation && (
        <>
          <mesh
            geometry={SHARED_RESTROOM_POLE_GEOMETRY}
            material={SHARED_RESTROOM_POLE_MATERIAL}
            position={[markerCenter[0], -presentationLift / 2, markerCenter[1]]}
            raycast={NO_RAYCAST}
            castShadow
            dispose={null}
          />
          <mesh
            geometry={SHARED_RESTROOM_ICON_GEOMETRY}
            material={SHARED_WHITE_ICON_MATERIAL}
            position={[markerCenter[0], entity.geometry.extrusionHeight + 0.032, markerCenter[1]]}
            raycast={NO_RAYCAST}
            dispose={null}
          />
        </>
      )}

    </group>
  );
});

const EntityMesh = memo(function EntityMesh(props: EntityMeshProps) {
  if (resolveStrategicLandmarkKind(props.entity)) {
    return (
      <StrategicLandmarkMesh
        entity={props.entity}
        segment={props.segment}
        selected={props.selected}
        hovered={props.hovered}
        filtersActive={props.filtersActive}
        isMatch={props.isMatch}
        layerOpacity={props.layerOpacity}
        sceneDiagonal={props.sceneDiagonal}
        hoverEnabled={PRECISE_HOVER_CAPABLE}
        onSelect={props.onSelect}
        onHover={props.onHover}
        onFocus={props.onFocus}
        onEnterInterior={props.onEnterInterior}
        onCursor={props.onCursor}
        moduleStateById={props.moduleStateById}
        exporuralRestroomEntityId={props.exporuralRestroomEntityId}
        reducedTruckGraphics={props.reducedTruckGraphics}
        pavilionExteriorLift={props.pavilionExteriorLift}
        reducedPavilionGraphics={props.reducedPavilionGraphics}
        suspendParkExperience={props.suspendParkExperience}
      />
    );
  }
  return <GenericEntityMesh {...props} />;
});

interface LotEntry {
  entity: MapEntity;
  lot: CommercialLot;
}

function lotColor(
  entry: LotEntry,
  segment: CommercialMapSegmentDefinition | null,
  filtersActive: boolean,
  isMatch: boolean,
  selected: boolean,
  hovered: boolean,
  infrastructureMode = false,
  target = new THREE.Color(),
  blend = new THREE.Color(),
) {
  const status = STATUS_CONFIG[toCommercialPhase(entry.lot.status)];
  const soldColor = soldLotSurfaceColor(entry.lot.status);
  const grass = Boolean(entry.lot.cession) || (isExternalPresentationLot(entry.entity, entry.lot) && externalLotUsesGrass(entry.lot.status));
  if (soldColor && !grass) return target.set(soldColor);
  const color = target.set(grass ? EXTERNAL_LOT_PALETTE.grass : status.color);
  if (infrastructureMode) color.lerp(blend.set('#c7d1cf'), 0.98);
  else if (filtersActive && !isMatch && !selected) color.lerp(blend.set('#c7d1c9'), 0.76);
  if (hovered) color.lerp(blend.set('#ffffff'), 0.1);
  if (selected) color.lerp(blend.set(grass ? EXTERNAL_LOT_PALETTE.selection : '#fff4b8'), 0.14);
  return color;
}

function eventBatchId(event: ThreeEvent<MouseEvent | PointerEvent>): number | null {
  if (typeof event.batchId === 'number') return event.batchId;
  const intersection = event.intersections.find((candidate) => candidate.object === event.object);
  return typeof intersection?.batchId === 'number' ? intersection.batchId : null;
}

function LotSelectionOutline({ entity }: { entity: MapEntity }) {
  const publicPolicy = usePublicScenePolicy();
  const geometry = useMemo(() => createEntityGeometry(entity), [entity]);
  const edges = useMemo(() => publicPolicy
    ? new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(publicLotOutlinePositions(entity), 3))
    : new THREE.EdgesGeometry(geometry, 28), [entity, geometry, publicPolicy]);
  useEffect(() => () => {
    edges.dispose();
    geometry.dispose();
  }, [edges, geometry]);

  return (
    <lineSegments geometry={edges} position={[0, entity.geometry.elevation + 0.085, 0]} raycast={NO_RAYCAST}>
      <lineBasicMaterial color={publicPolicy ? '#142331' : '#fff1a8'} depthTest={!publicPolicy} toneMapped={false} />
    </lineSegments>
  );
}

function SegmentLotAccents({
  entries,
  segmentByEntity,
  matchingEntityIds,
  filtersActive,
  layerOpacity,
}: {
  entries: LotEntry[];
  segmentByEntity: ReadonlyMap<string, CommercialMapSegmentDefinition>;
  matchingEntityIds: ReadonlySet<string>;
  filtersActive: boolean;
  layerOpacity: Record<string, number>;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const accents = useMemo(() => {
    // Eligible external lots use the inset frame, without a redundant central bar.
    // Other consumers retain their existing accents.
    const accentedEntries = entries.filter((entry) => !entry.lot.cession && !isSoldLot(entry.lot.status)
      && !(isExternalPresentationLot(entry.entity, entry.lot) && externalLotUsesGrass(entry.lot.status))
      && !isExporuralLandscapeLot(entry.entity) && segmentByEntity.has(entry.entity.id));
    if (accentedEntries.length === 0) return null;
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.66,
      metalness: 0.04,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, accentedEntries.length);
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();

    accentedEntries.forEach(({ entity }, index) => {
      const ring = withoutClosingPoint(entity.geometry.coordinates[0] ?? []);
      const xs = ring.map(([x]) => x);
      const zs = ring.map(([, z]) => z);
      const width = ring.length > 0
        ? Math.max(0.12, Math.max(...xs) - Math.min(...xs))
        : 0.12;
      const depth = ring.length > 0
        ? Math.max(0.12, Math.max(...zs) - Math.min(...zs))
        : 0.12;
      const horizontal = width >= depth;
      const [centerX, centerZ] = geometryCentroid(entity.geometry);
      position.set(
        centerX + (entity.publicIdentifier === 'Q-R-02' ? -0.7 : 0),
        entity.geometry.elevation + Math.max(0.025, entity.geometry.extrusionHeight) + 0.024,
        centerZ,
      );
      scale.set(
        horizontal ? Math.max(0.14, width * STATUS_MARK_LONG_RATIO) : Math.max(0.06, width * STATUS_MARK_SHORT_RATIO),
        0.028,
        horizontal ? Math.max(0.06, depth * STATUS_MARK_SHORT_RATIO) : Math.max(0.14, depth * STATUS_MARK_LONG_RATIO),
      );
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(index, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 3;
    return { accentedEntries, geometry, material, mesh };
  }, [entries, segmentByEntity]);

  useEffect(() => () => {
    disposeInstancedMesh(accents?.mesh);
    accents?.geometry.dispose();
    accents?.material.dispose();
  }, [accents]);

  useEffect(() => {
    if (!accents) return;
    accents.accentedEntries.forEach(({ entity, lot }, index) => {
      // Commercial phase owns the full surface; segment identity remains on the outline.
      const color = new THREE.Color(STATUS_CONFIG[toCommercialPhase(lot.status)].color);
      if (filtersActive && !matchingEntityIds.has(entity.id)) color.lerp(MAP_BACKGROUND_COLOR, 0.86);
      accents.mesh.setColorAt(index, color);
    });
    if (accents.mesh.instanceColor) accents.mesh.instanceColor.needsUpdate = true;
    invalidate();
  }, [accents, filtersActive, invalidate, matchingEntityIds, segmentByEntity]);

  useEffect(() => {
    if (!accents) return;
    const opacity = entries.length > 0 ? (layerOpacity[entries[0].entity.layerId] ?? 1) : 1;
    accents.material.opacity = opacity;
    accents.material.transparent = opacity < 0.995;
    accents.material.depthWrite = opacity > 0.42;
    accents.material.needsUpdate = true;
    invalidate();
  }, [accents, entries, invalidate, layerOpacity]);

  return accents
    ? <primitive object={accents.mesh} raycast={NO_RAYCAST} dispose={null} />
    : null;
}

function BatchedLots({
  entries,
  obstacles,
  confirmationObstacles,
  selectedEntityId,
  hoveredEntityId,
  matchingEntityIds,
  filtersActive,
  infrastructureMode,
  layerOpacity,
  segmentByEntity,
  salesSelectedLotIds,
  groupedPublicEntityIds,
  markerAnchors,
  onSelect,
  onHover,
  onFocus,
  onCursor,
}: {
  entries: LotEntry[];
  obstacles: readonly Coordinate[][];
  confirmationObstacles: readonly Coordinate[][];
  selectedEntityId: string | null;
  hoveredEntityId: string | null;
  matchingEntityIds: ReadonlySet<string>;
  filtersActive: boolean;
  infrastructureMode: boolean;
  layerOpacity: Record<string, number>;
  segmentByEntity: ReadonlyMap<string, CommercialMapSegmentDefinition>;
  /** Espaços no carrinho de Vendas: realce forte, sem alterar geometria. */
  salesSelectedLotIds: ReadonlySet<string>;
  groupedPublicEntityIds: ReadonlySet<string>;
  markerAnchors: ReadonlyMap<string, RowAnchor>;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onFocus: () => void;
  onCursor: (cursor: 'grab' | 'grabbing' | 'pointer') => void;
}) {
  const useSceneSaleInspectionStore = useParkExtension(useSaleInspectionStore);
  const parkStore = useParkStore();
  const publicPolicy = usePublicScenePolicy();
  const statusPixelRatio = useThree((state) => state.viewport.dpr);
  const saleInspectionLotIds = useSceneSaleInspectionStore(
    (state) => state.lotIdSet,
  );
  const geometryEntitiesRef = useRef<MapEntity[]>([]);
  if (geometryEntitiesRef.current.length !== entries.length || entries.some((entry, i) => entry.entity !== geometryEntitiesRef.current[i])) geometryEntitiesRef.current = entries.map(entry => entry.entity);
  const geometryEntities = geometryEntitiesRef.current;
  const invalidate = useThree((state) => state.invalidate);
  const reducedGraphics = COMMERCIAL_MAP_CANONICAL_CONTENT.reducedGraphics;
  const hoveredRef = useRef<string | null>(null);
  const pendingHoverRef = useRef<string | null>(null);
  const hoverFrameRef = useRef<number | null>(null);
  const visualStateRef = useRef({ selectedEntityId, hoveredEntityId });
  const previousTransientRef = useRef({ selectedEntityId: null as string | null, hoveredEntityId: null as string | null });
  const visualScratch = useRef({
    matrix: new THREE.Matrix4(),
    color: new THREE.Color(),
    blend: new THREE.Color(),
    border: new THREE.Color(),
  });
  visualStateRef.current = { selectedEntityId, hoveredEntityId };
  const entryByEntity = useMemo(() => new Map(entries.map((entry) => [entry.entity.id, entry])), [entries]);
  const lockSurfaces = useMemo(() => entries.map(({ entity, lot }) => {
    const confirmation = isExternalPresentationLot(entity, lot);
    const aligned = markerAnchors.get(entity.id);
    return {
      id: entity.id, status: lot.status, logoUrl: publicPolicy ? null : lot.saleLogoUrl, geometry: entity.geometry,
      confirmation: confirmation || Boolean(publicPolicy && entity.classification === 'SELLABLE_LOT'),
      preferredAnchor: aligned?.point, aligned,
      hideMarker: Boolean(lot.cession) || lot.publicSaleConfirmed === false || (groupedPublicEntityIds.has(entity.id) && !aligned),
    };
  }), [entries, groupedPublicEntityIds, markerAnchors, publicPolicy]);
  const inspectionOutline = useMemo(() => {
    if (publicPolicy || !saleInspectionLotIds.size) return null;
    const positions = entries.filter(entry => saleInspectionLotIds.has(entry.lot.id)).flatMap(({ entity }) => (
      publicLotOutlinePositions(entity).map((coordinate, index) => index % 3 === 1 ? coordinate + entity.geometry.elevation + .1 : coordinate)
    ));
    return positions.length ? new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)) : null;
  }, [entries, publicPolicy, saleInspectionLotIds]);
  useEffect(() => () => inspectionOutline?.dispose(), [inspectionOutline]);
  const batch = useMemo(() => {
    if (entries.length === 0) return null;
    const sourceGeometries = entries.map(({ entity, lot }) => {
      const geometry = createEntityGeometry(entity);
      geometry.setAttribute('exporuralTurf', new THREE.Float32BufferAttribute(
        new Float32Array(geometry.getAttribute('position').count).fill(isExternalPresentationLot(entity, lot) && externalLotUsesGrass(lot.status) ? 1 : !publicPolicy && isExporuralLandscapeLot(entity) ? 2 : 0), 1,
      ));
      createExternalLotStatusAttributes(geometry, entity, lot);
      if (!geometry.index) return geometry;
      const nonIndexed = geometry.toNonIndexed();
      geometry.dispose();
      return nonIndexed;
    });
    const vertexCount = sourceGeometries.reduce((sum, geometry) => sum + geometry.getAttribute('position').count, 0);
    const material = publicPolicy ? new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, ...lotSurfaceDepthBias }) : new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.94,
      metalness: 0,
      ...lotSurfaceDepthBias,
    });
    // Standard already receives the park's grain/roughness/normal detail below.
    // Avoid stacking a second procedural texture over the eligible grass.
    applyExporuralTurfMaterial(material, reducedGraphics, { reuseExistingSurfaceDetail: !publicPolicy, pixelRatio: statusPixelRatio });
    const mesh = new THREE.BatchedMesh(entries.length, vertexCount, 0, material);
    const entityByBatchId = new Map<number, string>();
    const batchIdByEntity = new Map<string, number>();
    const edgePositions: number[] = [];
    const edgeColors: number[] = [];
    const edgeRanges = new Map<string, { start: number; count: number }>();
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    const blend = new THREE.Color();

    sourceGeometries.forEach((geometry, index) => {
      const entry = entries[index];
      const geometryId = mesh.addGeometry(geometry);
      const batchId = mesh.addInstance(geometryId);
      matrix.makeTranslation(0, entry.entity.geometry.elevation, 0);
      mesh.setMatrixAt(batchId, matrix);
      const segment = publicPolicy ? null : segmentByEntity.get(entry.entity.id) ?? null;
      mesh.setColorAt(batchId, lotColor(
        entry,
        segment,
        false,
        true,
        false,
        false,
        false,
        color,
        blend,
      ));
      entityByBatchId.set(batchId, entry.entity.id);
      batchIdByEntity.set(entry.entity.id, batchId);

      const edgeGeometry = publicPolicy
        ? new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(publicLotOutlinePositions(entry.entity), 3))
        : new THREE.EdgesGeometry(geometry, 28);
      const positions = edgeGeometry.getAttribute('position');
      edgeRanges.set(entry.entity.id, { start: edgePositions.length / 3, count: positions.count });
      const borderColor = isExternalPresentationLot(entry.entity, entry.lot) && externalLotUsesGrass(entry.lot.status)
        ? new THREE.Color(EXTERNAL_LOT_PALETTE.boundary)
        : segment
        ? new THREE.Color(segment.palette.edge).lerp(new THREE.Color(STATUS_CONFIG[toCommercialPhase(entry.lot.status)].border), 0.12)
        : new THREE.Color(STATUS_CONFIG[toCommercialPhase(entry.lot.status)].border);
      for (let positionIndex = 0; positionIndex < positions.count; positionIndex += 1) {
        edgePositions.push(
          positions.getX(positionIndex),
          positions.getY(positionIndex) + entry.entity.geometry.elevation + 0.012,
          positions.getZ(positionIndex),
        );
        edgeColors.push(borderColor.r, borderColor.g, borderColor.b);
        if (publicPolicy) edgeColors.push(1);
      }
      edgeGeometry.dispose();
      geometry.dispose();
    });

    // BatchedMesh allocates its own attribute and does not copy source usage.
    (mesh.geometry.getAttribute('externalLotStatus') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    const edgeGeometry = new THREE.BufferGeometry();
    edgeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
    edgeGeometry.setAttribute('color', new THREE.Float32BufferAttribute(edgeColors, publicPolicy ? 4 : 3).setUsage(THREE.DynamicDrawUsage));
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    mesh.perObjectFrustumCulled = true;
    mesh.sortObjects = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return { mesh, material, edgeGeometry, edgeRanges, entityByBatchId, batchIdByEntity, raycast: mesh.raycast };
  // Entity identities are structurally shared by React Query across price/status updates.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geometryEntities, Boolean(publicPolicy)]);

  useLayoutEffect(() => {
    if (!batch || !publicPolicy) return;
    const colors = batch.edgeGeometry.getAttribute('color') as THREE.BufferAttribute;
    // The union replaces the grouped cadastral lines. Keep their buffer ranges
    // allocated so a cancellation can restore each original border in place.
    for (const [id, { start, count }] of batch.edgeRanges) {
      const alpha = groupedPublicEntityIds.has(id) ? 0 : 1;
      if (count === 0 || colors.getW(start) === alpha) continue;
      for (let i = start; i < start + count; i++) colors.setW(i, alpha);
      colors.addUpdateRange(start * 4, count * 4);
      colors.needsUpdate = true;
    }
    invalidate();
  }, [batch, groupedPublicEntityIds, invalidate, publicPolicy]);

  useLayoutEffect(() => {
    if (!batch) return;
    applyExporuralTurfMaterial(batch.material, reducedGraphics, { reuseExistingSurfaceDetail: batch.material instanceof THREE.MeshStandardMaterial, pixelRatio: statusPixelRatio });
    if (batch.material instanceof THREE.MeshStandardMaterial) applyParkSurfaceDetail(batch.material, 'lot', reducedGraphics);
  }, [batch, reducedGraphics, statusPixelRatio]);

  useSceneResource(batch, (current) => {
    current.edgeGeometry.dispose();
    current.material.dispose();
    disposeBatchedMesh(current.mesh);
  });

  useEffect(() => batch
    ? markExternalLotPresentationBatch(batch.mesh, batch.batchIdByEntity)
    : undefined, [batch]);

  const applyVisualState = useCallback((entityId: string) => {
    if (!batch) return;
    const entry = entryByEntity.get(entityId);
    if (!entry) return;
    const batchId = batch.batchIdByEntity.get(entityId);
    if (batchId === undefined) return;
    const { selectedEntityId: currentSelection, hoveredEntityId: currentHover } = visualStateRef.current;
    const selected = currentSelection === entityId;
    const hovered = currentHover === entityId;
    const scratch = visualScratch.current;
    const salesSelected = !entry.lot.cession && !isSoldLot(entry.lot.status) && salesSelectedLotIds.has(entry.lot.id);
    const color = lotColor(
      entry,
      publicPolicy ? null : segmentByEntity.get(entityId) ?? null,
      filtersActive,
      matchingEntityIds.has(entityId),
      selected,
      hovered,
      infrastructureMode,
      scratch.color,
      scratch.blend,
    );
    const external = isExternalPresentationLot(entry.entity, entry.lot);
    updateExternalLotStatusAttributes(batch.mesh, batchId, entry.entity, entry.lot, {
      hidden: infrastructureMode, dimmed: filtersActive && !matchingEntityIds.has(entityId) && !selected,
    });
    // A lavender cart cue is transient and distinct from the straw sale frame.
    if (publicPolicy && selected && !external && !entry.lot.cession && !isSoldLot(entry.lot.status)) color.set('#ffed91');
    if (salesSelected) color.lerp(scratch.blend.set(external ? EXTERNAL_LOT_PALETTE.cart : '#f2c94c'), external ? .32 : .62);
    const range = batch.mesh.getGeometryRangeAt(batch.mesh.getGeometryIdAt(batchId));
    const turf = batch.mesh.geometry.getAttribute('exporuralTurf') as THREE.BufferAttribute;
    const turfValue = entry.lot.cession || (external && externalLotUsesGrass(entry.lot.status)) ? 1 : !publicPolicy && isExporuralLandscapeLot(entry.entity) ? 2 : 0;
    if (range && turf.getX(range.vertexStart) !== turfValue) {
      (turf.array as Float32Array).fill(turfValue, range.vertexStart, range.vertexStart + range.vertexCount);
      turf.addUpdateRange(range.vertexStart, range.vertexCount);
      turf.needsUpdate = true;
    }
    batch.mesh.setColorAt(batchId, color);
    const edgeRange = batch.edgeRanges.get(entityId);
    if (edgeRange) {
      const segment = publicPolicy ? null : segmentByEntity.get(entityId);
      const border = scratch.border;
      if (entry.lot.cession || (external && externalLotUsesGrass(entry.lot.status))) border.set(EXTERNAL_LOT_PALETTE.boundary);
      else if (segment) border.set(segment.palette.edge).lerp(scratch.blend.set(STATUS_CONFIG[toCommercialPhase(entry.lot.status)].border), .12);
      else border.set(STATUS_CONFIG[toCommercialPhase(entry.lot.status)].border);
      const colors = batch.edgeGeometry.getAttribute('color') as THREE.BufferAttribute;
      if (Math.abs(colors.getX(edgeRange.start) - border.r) + Math.abs(colors.getY(edgeRange.start) - border.g) + Math.abs(colors.getZ(edgeRange.start) - border.b) > 1e-6) {
        for (let i = edgeRange.start; i < edgeRange.start + edgeRange.count; i++) colors.setXYZ(i, border.r, border.g, border.b);
        colors.addUpdateRange(edgeRange.start * colors.itemSize, edgeRange.count * colors.itemSize);
        colors.needsUpdate = true;
      }
    }
    const lift = lotPresentationLift(selected, hovered, salesSelected);
    scratch.matrix.makeTranslation(0, entry.entity.geometry.elevation + lift, 0);
    batch.mesh.setMatrixAt(batchId, scratch.matrix);
  }, [batch, entryByEntity, filtersActive, infrastructureMode, matchingEntityIds, publicPolicy, salesSelectedLotIds, segmentByEntity]);

  useEffect(() => {
    if (!batch) return;
    entries.forEach(entry => applyVisualState(entry.entity.id));
    invalidate();
  }, [applyVisualState, batch, entries, filtersActive, invalidate, matchingEntityIds, saleInspectionLotIds, salesSelectedLotIds]);

  useEffect(() => {
    if (!batch) return;
    const previous = previousTransientRef.current;
    const changedIds = new Set([
      previous.selectedEntityId,
      previous.hoveredEntityId,
      selectedEntityId,
      hoveredEntityId,
    ].filter((id): id is string => Boolean(id)));
    changedIds.forEach(applyVisualState);
    previousTransientRef.current = { selectedEntityId, hoveredEntityId };
    if (changedIds.size > 0) invalidate();
  }, [applyVisualState, batch, hoveredEntityId, invalidate, selectedEntityId]);

  useEffect(() => {
    if (!batch) return;
    const opacity = entries.length > 0 ? (layerOpacity[entries[0].entity.layerId] ?? 1) : 1;
    batch.material.opacity = opacity;
    const transparencyChanged = batch.material.transparent !== (opacity < 0.995);
    batch.material.transparent = opacity < 0.995;
    batch.material.depthWrite = opacity > 0.42;
    if (transparencyChanged) batch.material.needsUpdate = true;
    invalidate();
  }, [batch, entries, invalidate, layerOpacity]);

  useEffect(() => () => {
    if (hoverFrameRef.current !== null) cancelAnimationFrame(hoverFrameRef.current);
  }, []);

  const queueHover = useCallback((entityId: string | null) => {
    pendingHoverRef.current = entityId;
    if (hoverFrameRef.current !== null) return;
    hoverFrameRef.current = requestAnimationFrame(() => {
      hoverFrameRef.current = null;
      const next = pendingHoverRef.current;
      if (next === hoveredRef.current) return;
      hoveredRef.current = next;
      onCursor(next ? 'pointer' : 'grab');
      onHover(next);
    });
  }, [onCursor, onHover]);

  if (!batch) return null;
  const selectedEntity = entries.find((entry) => entry.entity.id === selectedEntityId)?.entity;
  const resolveEntityId = (event: ThreeEvent<MouseEvent | PointerEvent>) => {
    const batchId = eventBatchId(event);
    return batchId === null ? null : (batch.entityByBatchId.get(batchId) ?? null);
  };

  return (
    <>
      <SoldLotLocks surfaces={lockSurfaces} obstacles={obstacles} confirmationObstacles={confirmationObstacles} selectedId={selectedEntityId} hoveredId={hoveredEntityId}
        opacity={entries.length ? layerOpacity[entries[0].entity.layerId] ?? 1 : 1}
        infrastructureMode={infrastructureMode} matchingIds={matchingEntityIds} filtersActive={filtersActive} publicScene={Boolean(publicPolicy)} />
      <ExternalLotFrames entries={entries} selectedId={selectedEntityId} hoveredId={hoveredEntityId}
        cartIds={salesSelectedLotIds} matchingIds={matchingEntityIds} filtersActive={filtersActive}
        infrastructureMode={infrastructureMode} publicScene={Boolean(publicPolicy)}
        groupedPublicEntityIds={groupedPublicEntityIds}
        opacity={entries.length ? layerOpacity[entries[0].entity.layerId] ?? 1 : 1} />
      {!infrastructureMode && !publicPolicy ? (
        <>
          <ExporuralLandscape
            entities={geometryEntities}
            opacity={entries.length ? layerOpacity[entries[0].entity.layerId] ?? 1 : 1}
          />
          <SegmentLotAccents
            entries={entries}
            segmentByEntity={segmentByEntity}
            matchingEntityIds={matchingEntityIds}
            filtersActive={filtersActive}
            layerOpacity={layerOpacity}
          />
        </>
      ) : null}
      <primitive
        object={batch.mesh}
        raycast={batch.raycast}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          if (!isMapSelectionClick(event.delta, event.nativeEvent)) return;
          const entityId = resolveEntityId(event);
          if (entityId) onSelect(entityId);
        }}
        onDoubleClick={(event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          if (!isMapSelectionClick(event.delta, event.nativeEvent)) return;
          const entityId = resolveEntityId(event);
          if (!entityId) return;
          onSelect(entityId);
          onFocus();
        }}
        {...(PRECISE_HOVER_CAPABLE ? {
          onPointerMove: (event: ThreeEvent<PointerEvent>) => {
            event.stopPropagation();
                if (
                  event.nativeEvent.pointerType === "touch" ||
                  parkStore.getState().cameraNavigating
                )
                  return;
            const entityId = resolveEntityId(event);
            queueHover(entityId);
          },
          onPointerOut: () => {
                if (parkStore.getState().cameraNavigating) return;
            queueHover(null);
          },
        } : {})}
      />
      <lineSegments geometry={batch.edgeGeometry} raycast={NO_RAYCAST}>
        <lineBasicMaterial
          depthTest={!publicPolicy}
          depthWrite={false}
          vertexColors
          transparent
          opacity={Math.min(
            infrastructureMode ? 0.06 : 0.7,
            (entries.length > 0 ? layerOpacity[entries[0].entity.layerId] ?? 1 : 1)
              * (infrastructureMode ? 0.06 : filtersActive ? 0.46 : 0.7),
          )}
          toneMapped={false}
        />
      </lineSegments>
      {selectedEntity && <LotSelectionOutline entity={selectedEntity} />}
      {inspectionOutline && <lineSegments geometry={inspectionOutline} raycast={NO_RAYCAST} renderOrder={3}>
        <lineBasicMaterial color="#22bfd4" depthWrite={false} toneMapped={false} />
      </lineSegments>}
    </>
  );
}

const EntityLabel = memo(function EntityLabel({
  entity,
  lot,
  selected,
  hovered,
  filtersActive,
  isMatch,
  cinematicHidden,
  gastronomyAnchor,
  pavilion5ExteriorLift = 0,
  parkPreview,
}: {
  entity: MapEntity;
  lot?: CommercialLot;
  selected: boolean;
  hovered: boolean;
  filtersActive: boolean;
  isMatch: boolean;
  cinematicHidden: boolean;
  gastronomyAnchor?: GastronomyMarkerAnchor['position'];
  pavilion5ExteriorLift?: number;
  parkPreview?: boolean;
}) {
  const metadata = useMemo(() => normalizeMapEntityMetadata(entity, lot), [entity, lot]);
  const classification = entity.classification;
  const isRoad = classification === 'ROAD' || classification === 'PEDESTRIAN_PATH';
  const isQuadra = classification === 'QUADRA' || entity.metadata.renderMode === 'outline';
  const isGate = classification === 'GATE';
  const isRestroom = classification === 'RESTROOM' || classification === 'CHEMICAL_RESTROOM';
  const isArchitecturalLandmark = Boolean(resolveStrategicLandmarkKind(entity));
  const contextualDisplayName = rearContextualLabelForOfficialOwner(entity.publicIdentifier)
    ?? metadata.officialDisplayName;
  const contextualRoadAnchor = rearContextualLabelAnchorForOfficialOwner(entity.publicIdentifier);
  const dimmed = Boolean(lot && filtersActive && !isMatch && !selected);
  const status = lot ? STATUS_CONFIG[toCommercialPhase(lot.status)] : null;
  const lotPresentation = lot && !parkPreview ? resolveLotTooltipPresentation(lot) : null;
  const parkStatus = lot?.cession ? lot.cession.marker === 'FENASOJA' ? 'Uso FENASOJA' : 'Cedido'
    : lot?.status === 'SOLD' ? 'Vendido' : lot?.status === 'AVAILABLE' ? 'Disponível' : 'Indisponível';
  const labelHeight = entityLabelHeight(entity, pavilion5ExteriorLift);

  const mode = selected ? 'focus' : 'hover';
  const variant = `is-contextual ${selected ? 'is-selected' : hovered ? 'is-hovered' : 'is-transient'}`;

  return (
    <Html
      position={gastronomyAnchor ?? [
        contextualRoadAnchor?.[0] ?? metadata.labelAnchor[0],
        entity.geometry.elevation + labelHeight,
        contextualRoadAnchor?.[1] ?? metadata.labelAnchor[1],
      ]}
      transform={false}
      eps={0.001}
      zIndexRange={[22, 2]}
      calculatePosition={gastronomyAnchor ? calculateGastronomyLabelPosition : calculateContextualLabelPosition}
      style={{
        pointerEvents: 'none',
        transform: gastronomyAnchor ? 'translate3d(-50%, 18px, 0)'
          : isSoldLot(lot?.status) ? 'translate3d(-50%, calc(-100% - 24px), 0)' : 'translate3d(-50%, -100%, 0)',
        visibility: cinematicHidden ? 'hidden' : 'visible',
      }}
    >
      {lot && parkPreview ? (
        <div className="park-lot-preview" data-map-entity-id={entity.id} data-map-label-mode={mode}
          data-status={lot.status} role="tooltip">
          <strong>{[resolveLotIdentity(lot, entity).title, metadata.block && quadraLabel(metadata.block)].filter(Boolean).join(' · ')}</strong>
          <div><span>{lot.officialAreaSqm != null ? AREA_NUMBER.format(lot.officialAreaSqm) + ' m²' : 'Metragem não informada'}</span><b>{parkStatus}</b></div>
        </div>
      ) : lot ? (
        <div data-map-entity-id={entity.id} data-map-label-mode={mode} className={`commercial-map-label is-lot ${lotPresentation?.buyerName ? 'has-buyer' : ''} ${variant} ${dimmed ? 'is-dimmed' : ''}`}>
          <span aria-label={resolveLotIdentity(lot, entity).full}>{resolveLotIdentity(lot, entity).title}</span>
          {metadata.block && <strong>{quadraLabel(metadata.block)}</strong>}
          {entity.segmentId && typeof entity.metadata.segmentName === 'string' && <small>{entity.metadata.segmentName}</small>}
          {lot.officialAreaSqm && (
            <small className="commercial-map-label-area">{AREA_NUMBER.format(lot.officialAreaSqm)} m²</small>
          )}
          {status && <small><b aria-hidden="true">{status.symbol}</b> {status.label}</small>}
          {lotPresentation?.buyerName && (
            <small className="commercial-map-label-buyer"><span>Comprador:</span> {lotPresentation.buyerName}</small>
          )}
        </div>
      ) : isRoad ? (
        <div data-map-entity-id={entity.id} data-map-label-mode={mode} className={`commercial-map-label is-road ${variant}`}><span>{contextualDisplayName}</span></div>
      ) : isQuadra ? (
        <div data-map-entity-id={entity.id} data-map-label-mode={mode} className={`commercial-map-label is-quadra ${variant}`}>
          <span>{quadraLabel(metadata.officialDisplayName || entity.publicIdentifier)}</span>
        </div>
      ) : (
        <div
          data-map-entity-id={entity.id}
          data-map-label-mode={mode}
          className={`commercial-map-label is-structure ${isGate ? 'is-access' : ''} ${isRestroom ? 'is-restroom' : ''} ${isArchitecturalLandmark && !isRestroom ? 'is-architectural-landmark' : ''} ${variant}`}
        >
          {metadata.structureCode && <strong className="commercial-map-label-code">{isRestroom ? 'E' : metadata.structureCode}</strong>}
          <span>{contextualDisplayName}</span>
        </div>
      )}

    </Html>
  );
});


interface LunarCameraControlSnapshot {
  enabled: boolean;
  enableDamping: boolean;
  dampingFactor: number;
  enablePan: boolean;
  enableRotate: boolean;
  enableZoom: boolean;
  zoomToCursor: boolean;
  autoRotate: boolean;
}

interface CameraLensState {
  fov: number;
  near: number;
  far: number;
  zoom: number;
  viewOffset?: ContextualCameraViewOffset;
}

interface DeterministicCameraTransition {
  active: boolean;
  sequence: number;
  source: string;
  startedAt: number;
  durationMs: number;
  fromPosition: THREE.Vector3;
  fromTarget: THREE.Vector3;
  fromQuaternion: THREE.Quaternion;
  fromLens: CameraLensState;
  toPosition: THREE.Vector3;
  toTarget: THREE.Vector3;
  toQuaternion: THREE.Quaternion;
  toLens: CameraLensState;
}

interface LunarCameraSnapshot {
  position: THREE.Vector3;
  target: THREE.Vector3;
  quaternion: THREE.Quaternion;
  fov: number;
  near: number;
  far: number;
  zoom: number;
  viewOffset: ContextualCameraViewOffset;
  exposure: number;
  controls: LunarCameraControlSnapshot;
}

interface LunarCameraPathState {
  active: boolean;
  returning: boolean;
  sequence: number;
  returnSequence: number;
  startedAt: number;
  returnStartedAt: number;
  lastPhase: ReturnType<typeof lunarLaunchPhaseAt>;
  snapshot: LunarCameraSnapshot | null;
  anchor: THREE.Vector3;
  mapTarget: THREE.Vector3;
  outward: THREE.Vector3;
  side: THREE.Vector3;
  exteriorPosition: THREE.Vector3;
  exteriorTarget: THREE.Vector3;
  chasePosition: THREE.Vector3;
  chaseTarget: THREE.Vector3;
  completionPosition: THREE.Vector3;
  completionTarget: THREE.Vector3;
  finalPosition: THREE.Vector3;
  finalTarget: THREE.Vector3;
  returnPosition: THREE.Vector3;
  returnTarget: THREE.Vector3;
  returnQuaternion: THREE.Quaternion;
  returnFov: number;
  returnNear: number;
  returnFar: number;
  returnZoom: number;
  returnExposure: number;
  rocketHeight: number;
  exteriorDistance: number;
  exteriorSideOffset: number;
  exteriorHeightRatio: number;
  exteriorTargetHeightRatio: number;
  chaseDistance: number;
  chaseSideOffset: number;
  exteriorFov: number;
  chaseFov: number;
  finalFov: number;
}

const LUNAR_CAMERA_INITIAL_SETTLE_END = 0.88;
const LUNAR_CAMERA_RETURN_DURATION = 1.18;

function writeLunarExteriorPose(
  path: LunarCameraPathState,
  altitude: number,
  position: THREE.Vector3,
  target: THREE.Vector3,
  approach = 1,
) {
  const rise = smootherstep(rangeProgress(altitude, 0, path.rocketHeight));
  position.copy(path.anchor)
    .addScaledVector(path.outward, path.exteriorDistance + path.rocketHeight * (rise * 0.72 + (1 - approach) * 0.36))
    .addScaledVector(path.side, path.exteriorSideOffset - (1 - approach) * path.rocketHeight * 0.16);
  position.y = path.anchor.y + path.rocketHeight * (path.exteriorHeightRatio - rise * 0.72) + altitude;
  target.copy(path.anchor);
  target.y = path.anchor.y + path.rocketHeight * (path.exteriorTargetHeightRatio - rise * 0.055) + altitude;
}

function writeLunarChasePose(
  path: LunarCameraPathState,
  altitude: number,
  position: THREE.Vector3,
  target: THREE.Vector3,
) {
  position.copy(path.anchor)
    .addScaledVector(path.outward, path.chaseDistance)
    .addScaledVector(path.side, path.chaseSideOffset);
  position.y = path.anchor.y + altitude + path.rocketHeight * 2.45;
  target.copy(path.anchor);
  target.y += altitude + path.rocketHeight * 0.36;
}

function setLunarLookQuaternion(
  quaternion: THREE.Quaternion,
  matrix: THREE.Matrix4,
  position: THREE.Vector3,
  target: THREE.Vector3,
  up: THREE.Vector3,
) {
  matrix.lookAt(position, target, up);
  quaternion.setFromRotationMatrix(matrix);
}

/** Dados mínimos de enquadramento de um recorte (segmento oficial ou link público). */
type SegmentFraming = Pick<CommercialMapSegmentDefinition, 'id' | 'camera'>;

/** Enquadramento neutro do recorte público: folga suficiente para ver o entorno. */
const PUBLIC_FOCUS_FRAMING = {
  id: 'public-focus' as CommercialMapSegmentId,
  camera: {
    direction: [0.58, 0.72, 0.6] as const,
    padding: 1.22,
    minDistanceRatio: 0.1,
    maxDistanceRatio: 2.2,
  },
} satisfies SegmentFraming;

const PUBLIC_COMPANY_PORTRAIT_FRAMING: SegmentFraming = {
  ...PUBLIC_FOCUS_FRAMING,
  // Keep nearby blocks square to the narrow screen and reduce ground-plane foreshortening.
  camera: { ...PUBLIC_FOCUS_FRAMING.camera, direction: [0.025, 0.98, 0.19], padding: 1.07 },
};

function CameraRig({
  timelineViewReader,
  replay,
  christmasEnabled,
  selectedEntity,
  interiorEntity,
  interiorRequest,
  extent,
  lunarTreeEntity,
  isolatedArea,
  exteriorRenderedEntities,
  resolvedSegmentByEntity,
  gastronomyStructureIds,
  segmentOverride,
  publicFocusEntityIds,
  publicCompanyPresentation,
  publicCompanyFocus,
  initialPublicView,
  hydrologicalModeActive,
  pavilion5ExteriorLift,
  inputEnabled,
}: {
  inputEnabled: boolean;
  replay?: ReplaySession | null;
  timelineViewReader?: TimelineViewReader;
  christmasEnabled: boolean;
  selectedEntity: MapEntity | null;
  interiorEntity: MapEntity | null;
  interiorRequest: InteriorCameraRequest | null;
  extent: SceneExtent;
  lunarTreeEntity: MapEntity | null;
  isolatedArea?: CommercialMapSegmentId | null;
  exteriorRenderedEntities: MapEntity[];
  resolvedSegmentByEntity: ReadonlyMap<string, CommercialMapSegmentDefinition>;
  gastronomyStructureIds: ReadonlySet<string>;
  segmentOverride?: CommercialMapSegmentDefinition | null;
  publicFocusEntityIds?: ReadonlySet<string> | null;
  publicCompanyPresentation: boolean;
  publicCompanyFocus?: PublicCompanyFocus | null;
  initialPublicView?: PublicNavigation | null;
  hydrologicalModeActive: boolean;
  pavilion5ExteriorLift: number;
}) {
  const useSceneChristmasSession = useParkExtension(useChristmasSession);
  const parkStore = useParkStore();
  const sceneSoyHarvestCameraOwned = useParkCameraLease(
    isSoyHarvestCameraOwned,
  );
  const useSceneVisitStore = useParkExtension(useVisitStore);
  const sceneChristmasCameraOwned = useParkCameraLease(isChristmasCameraOwned);
  const useSceneSaleInspectionStore = useParkExtension(useSaleInspectionStore);
  const publicPolicy = usePublicScenePolicy();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  useEffect(() => {
    const controls = controlsRef.current;
    if (controls) {
      markCommercialMapStage('controls-created');
      return registerCommercialMapControlsDiagnostics(controls);
    }
  }, []);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const gl = useThree((state) => state.gl);
  const replayRef = useRef(replay);
  replayRef.current = replay;
  const replayRestoreAt = useRef(-Infinity);
  const setEvents = useThree(state => state.setEvents);
  const getScene = useThree(state => state.get);
  const restoreView = useRef(initialPublicView);
  useLayoutEffect(() => { restoreView.current = initialPublicView; }, [initialPublicView]);
  const visitLease = useVisitCameraLease(camera, controlsRef, invalidate);
  const visitEnabled = visitLease.enabled;
  const visitRestoredAt = visitLease.restoredAt;
  const soyLease = useSoyHarvestCameraLease(camera, controlsRef, invalidate);
  const soyEnabled = soyLease.enabled;
  const soyRestoredAt = soyLease.restoredAt;
  const christmasActive = useSceneChristmasSession(
    (state) =>
      state.phase === "preparing" ||
      state.phase === "flying" ||
      state.returning,
  );
  const christmasLease = useChristmasCameraLease(
    christmasEnabled && !publicPolicy,
    camera,
    controlsRef,
    gl,
    invalidate,
    () => {
      const state = parkStore.getState();
      const focused = exteriorRenderedEntities.find(
        (entity) => entity.id === state.selectedEntityId,
      );
      const night =
        state.nightModeActive ||
        Boolean(
          focused &&
          state.selectionWithoutFocusId !== focused.id &&
          resolveStrategicLandmarkKind(focused) === "amusement-park",
        );
      return (
        !sceneSoyHarvestCameraOwned() &&
        !useSceneVisitStore.getState().enabled &&
        !state.interiorEntityId &&
        !state.activeSegmentId &&
        state.workspaceMode === "3d" &&
        !state.hydrologicalModeActive &&
        !state.parkingInspectionOpen &&
        !state.salesPresentationActive &&
        state.lunarLaunchPhase === "idle" &&
        !state.lunarLaunchReturning &&
        (night || state.sunrisePhase !== "running")
      );
    },
  );
  const christmasRestoredAt = christmasLease.lastRestore;
  const cinematicBlocksResizeRefit = useCallback(
    () =>
      Boolean(replayRef.current) ||
      performance.now() - replayRestoreAt.current <
        COMMERCIAL_MAP_MANUAL_NAVIGATION_REFIT_SUPPRESSION_MS ||
      sceneSoyHarvestCameraOwned() ||
      sceneChristmasCameraOwned() ||
      performance.now() -
        Math.max(
          soyRestoredAt.current || -Infinity,
          christmasRestoredAt.current,
        ) <
        COMMERCIAL_MAP_MANUAL_NAVIGATION_REFIT_SUPPRESSION_MS,
    [
      christmasRestoredAt,
      soyRestoredAt,
      sceneChristmasCameraOwned,
      sceneSoyHarvestCameraOwned,
    ],
  );
  useEffect(() => {
    const key = gl.domElement.closest<HTMLElement>('[data-public-navigation]')?.dataset.publicNavigation;
    if (!key) return;
    const save = () => {
      if (controlsRef.current && camera instanceof THREE.PerspectiveCamera && gl.domElement.dataset.commercialMapReady === 'true') {
        savePublicNavigation(key, { position: camera.position.toArray(), target: controlsRef.current.target.toArray(), zoom: camera.zoom, fov: camera.fov });
      }
    };
    window.addEventListener(PUBLIC_NAVIGATION_SAVE_EVENT, save);
    window.addEventListener('pagehide', save);
    return () => {
      if (gl.domElement.isConnected) save();
      window.removeEventListener(PUBLIC_NAVIGATION_SAVE_EVENT, save);
      window.removeEventListener('pagehide', save);
    };
  }, [camera, gl]);
  const interiorFrame = interiorRequest?.entityId === interiorEntity?.id ? interiorRequest : null;
  const desiredAngles = useMemo(() => ({
    minPolarAngle: interiorFrame?.minPolarAngle ?? COMMERCIAL_MAP_MIN_POLAR_ANGLE,
    maxPolarAngle: interiorFrame?.maxPolarAngle ?? Math.PI / 2.08,
    minAzimuthAngle: interiorFrame?.minAzimuthAngle ?? (!interiorEntity && selectedEntity && resolveStrategicLandmarkKind(selectedEntity) === 'mirante-pavilion' ? -2.65 : -Infinity),
    maxAzimuthAngle: interiorFrame?.maxAzimuthAngle ?? (!interiorEntity && selectedEntity && resolveStrategicLandmarkKind(selectedEntity) === 'mirante-pavilion' ? -0.9 : Infinity),
  }), [interiorEntity, interiorFrame, selectedEntity]);
  const [appliedAngles, setAppliedAngles] = useState(desiredAngles);
  const preset = useCommercialMapStore((state) => state.cameraPreset);
  const cameraSequence = useCommercialMapStore((state) => state.cameraSequence);
  const activeSegmentId = useCommercialMapStore((state) => state.activeSegmentId);
  const requestedSegment = segmentOverride?.id === activeSegmentId ? segmentOverride : getCommercialMapSegment(activeSegmentId);
  const activeSegment = requestedSegment?.behavior.interaction === 'filter-and-focus' ? requestedSegment : null;
  const activeSegmentEntities = useMemo(
    () => activeSegment ? exteriorRenderedEntities.filter((entity) => activeSegment.id === 'gastronomia'
      ? gastronomyStructureIds.has(entity.id) : resolvedSegmentByEntity.get(entity.id)?.id === activeSegment.id) : [],
    [activeSegment, exteriorRenderedEntities, gastronomyStructureIds, resolvedSegmentByEntity],
  );
  // Consulta pública: o enquadramento inicial e o "Reenquadrar área" usam os
  // lotes do link, não o parque inteiro. Os limites de segurança da câmera
  // continuam sendo os do parque, para o visitante poder explorar o entorno.
  const publicFocusEntities = useMemo(
    () => (publicFocusEntityIds && publicFocusEntityIds.size > 0
      ? exteriorRenderedEntities.filter((entity) => publicFocusEntityIds.has(entity.id))
      : []),
    [exteriorRenderedEntities, publicFocusEntityIds],
  );
  const publicCompanyFocusEntities = useMemo(() => {
    if (!publicPolicy || !publicCompanyFocus || interiorEntity) return [];
    const requestedIds = new Set(publicCompanyFocus.entityIds);
    return exteriorRenderedEntities.filter(entity => requestedIds.has(entity.id)
      && publicPolicy.interactiveEntityIds.has(entity.id));
  }, [exteriorRenderedEntities, interiorEntity, publicCompanyFocus, publicPolicy]);
  const publicAreaFraming = publicCompanyPresentation
    && usesPortraitPublicFraming(size.width, typeof window === 'undefined' ? size.height : window.innerHeight)
    ? PUBLIC_COMPANY_PORTRAIT_FRAMING : PUBLIC_FOCUS_FRAMING;
  const framingSegment = activeSegment ?? (publicFocusEntities.length > 0 ? publicAreaFraming : null);
  const framingSegmentEntities = publicFocusEntities.length > 0
    ? publicFocusEntities
    : activeSegmentEntities;
  const parkingInspectionOpen = useCommercialMapStore((state) => state.parkingInspectionOpen);
  const parkingCameraSequence = useCommercialMapStore((state) => state.parkingCameraSequence);
  const parkingCameraView = useCommercialMapStore((state) => state.parkingCameraView);
  const selectedParkingBlockId = useCommercialMapStore((state) => state.selectedParkingBlockId);
  const selectedParkingSpaceId = useCommercialMapStore((state) => state.selectedParkingSpaceId);
  const activePanel = useCommercialMapStore((state) => state.activePanel === 'details-layers' ? 'details' : state.activePanel);
  const setCameraNavigating = useCommercialMapStore((state) => state.setCameraNavigating);
  const parkingActive = parkingInspectionOpen
    && rearParkingVisibleInArea(isolatedArea)
    && !hydrologicalModeActive;
  const parkingFocusBounds = useMemo(
    () => getRearParkingFocusBounds(
      selectedParkingBlockId,
      parkingCameraView === 'detail' ? selectedParkingSpaceId : null,
      parkingCameraView,
    ),
    [
      parkingCameraView,
      selectedParkingBlockId,
      selectedParkingSpaceId,
    ],
  );
  const parkingFramingExtent = useMemo<SceneExtent>(() => {
    const width = Math.max(1, parkingFocusBounds.maxX - parkingFocusBounds.minX);
    const depth = Math.max(1, parkingFocusBounds.maxZ - parkingFocusBounds.minZ);
    return {
      ...parkingFocusBounds,
      width,
      depth,
      centerX: (parkingFocusBounds.minX + parkingFocusBounds.maxX) / 2,
      centerZ: (parkingFocusBounds.minZ + parkingFocusBounds.maxZ) / 2,
      maxHeight: 1,
      diagonal: Math.hypot(width, depth),
    };
  }, [parkingFocusBounds]);
  // Parking may temporarily use a closer minimum; closing it transitions back
  // to the exterior safety envelope through the same damped camera path.
  const [parkingControlLimits, setParkingControlLimits] = useState<{
    minDistance: number;
    maxDistance: number;
  } | null>(null);
  const lunarLaunchPhase = useCommercialMapStore((state) => state.lunarLaunchPhase);
  const lunarLaunchSequence = useCommercialMapStore((state) => state.lunarLaunchSequence);
  const lunarLaunchStartedAt = useCommercialMapStore((state) => state.lunarLaunchStartedAt);
  const lunarLaunchSkipRequested = useCommercialMapStore((state) => state.lunarLaunchSkipRequested);
  const lunarLaunchReturnSequence = useCommercialMapStore((state) => state.lunarLaunchReturnSequence);
  const lunarLaunchReturning = useCommercialMapStore((state) => state.lunarLaunchReturning);
  const lunarCameraLocked = lunarLaunchPhase !== 'idle' || lunarLaunchReturning;
  const lunarCameraLockedRef = useRef(lunarCameraLocked);
  lunarCameraLockedRef.current = lunarCameraLocked;
  const navigationExtent = useMemo(
    () => commercialMapNavigationExtent(extent),
    [extent],
  );
  const parkCameraDistanceBounds = useMemo(
    () => resolveCommercialMapCameraDistanceBounds({
      bounds: extent,
      verticalFovDegrees: 38,
      aspect: size.width / Math.max(size.height, 1),
    }),
    [extent, size.height, size.width],
  );
  const cameraDistanceBounds = useMemo(
    () => {
      const regional = resolveCommercialMapCameraDistanceBounds({
        bounds: navigationExtent,
        verticalFovDegrees: 38,
        aspect: size.width / Math.max(size.height, 1),
      });
      return {
        ...parkCameraDistanceBounds,
        maxDistance: Math.max(parkCameraDistanceBounds.maxDistance, regional.maxDistance),
      };
    },
    [parkCameraDistanceBounds, navigationExtent, size.height, size.width],
  );
  const cameraFarPlane = useMemo(
    () => resolveCommercialMapCameraFarPlane(navigationExtent, cameraDistanceBounds.maxDistance),
    [cameraDistanceBounds.maxDistance, navigationExtent],
  );
  const selectedKind = selectedEntity ? resolveStrategicLandmarkKind(selectedEntity) : null;
  const lactalisSelected = !interiorEntity && selectedKind === 'lactalis-cultural-stage';
  const miranteSelected = !interiorEntity && selectedKind === 'mirante-pavilion';
  const miranteExtent = useMemo(
    () => (miranteSelected && selectedEntity ? getEntityExtent(selectedEntity) : null),
    [miranteSelected, selectedEntity],
  );
  const segmentExtent = useMemo(
    () => (activeSegment && activeSegmentEntities.length > 0
      ? getSceneExtent(activeSegmentEntities)
      : null),
    [activeSegment, activeSegmentEntities],
  );
  const focusedCameraDistanceBounds = useMemo(
    () => resolveCommercialMapCameraDistanceBounds({
      bounds: miranteExtent ?? segmentExtent ?? extent,
      verticalFovDegrees: 38,
      aspect: size.width / Math.max(size.height, 1),
    }),
    [extent, miranteExtent, segmentExtent, size.height, size.width],
  );
  // Registered close ranges for small landmarks; global limits remain shared.
  const requestedMinimumDistance = lactalisSelected
    ? LACTALIS_STAGE_LAYOUT.camera.minimumDistance
    : selectedKind === 'fenasoja-headquarters' && !interiorEntity
      ? 1.5
    : selectedKind === 'chopp-truck' && !interiorEntity
      ? CHOPP_TRUCK_SITE.minimumCameraDistance
    : miranteExtent
    ? Math.max(7.5, miranteExtent.diagonal * 0.8)
    : segmentExtent && activeSegment
      ? Math.max(6.5, segmentExtent.diagonal * activeSegment.camera.minDistanceRatio)
      : isolatedArea
        ? Math.max(6.5, extent.diagonal * 0.12)
        : cameraDistanceBounds.minDistance;
  const requestedMaximumDistance = miranteExtent
    ? Math.max(30, miranteExtent.diagonal * 4, focusedCameraDistanceBounds.maxDistance)
    : segmentExtent && activeSegment
      ? Math.max(
          96,
          segmentExtent.diagonal * activeSegment.camera.maxDistanceRatio,
          focusedCameraDistanceBounds.maxDistance,
        )
      : isolatedArea
        ? Math.max(96, extent.diagonal * 2.15, focusedCameraDistanceBounds.maxDistance)
        : cameraDistanceBounds.maxDistance;
  const controlsMinimumDistance = Math.min(
    requestedMinimumDistance,
    cameraDistanceBounds.maxDistance,
  );
  const controlsMaximumDistance = Math.max(
    controlsMinimumDistance,
    Math.min(requestedMaximumDistance, cameraDistanceBounds.maxDistance),
  );
  const effectiveControlsMinimumDistance = interiorFrame?.minDistance ?? parkingControlLimits?.minDistance
    ?? controlsMinimumDistance;
  const effectiveControlsMaximumDistance = interiorFrame?.maxDistance ?? parkingControlLimits?.maxDistance
    ?? controlsMaximumDistance;
  const [appliedControlLimits, setAppliedControlLimits] = useState(() => ({
    minDistance: effectiveControlsMinimumDistance,
    maxDistance: effectiveControlsMaximumDistance,
  }));
  const targetPosition = useRef(new THREE.Vector3());
  const targetLookAt = useRef(new THREE.Vector3(extent.centerX, 0, extent.centerZ));
  const animating = useRef(false);
  const [transitionControlsLocked, setTransitionControlsLocked] = useState(false);
  const cameraTransition = useRef<DeterministicCameraTransition>({
    active: false,
    sequence: 0,
    source: 'initial',
    startedAt: 0,
    durationMs: 0,
    fromPosition: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    fromQuaternion: new THREE.Quaternion(),
    fromLens: { fov: 38, near: 0.05, far: 720, zoom: 1 },
    toPosition: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
    toQuaternion: new THREE.Quaternion(),
    toLens: { fov: 38, near: 0.05, far: 720, zoom: 1 },
  });
  const transitionScratch = useRef({
    matrix: new THREE.Matrix4(),
    up: new THREE.Vector3(0, 1, 0),
    direction: new THREE.Vector3(),
    spherical: new THREE.Spherical(),
  });
  const navigation = useRef({
    active: false,
    navigating: false,
    settling: false,
    stableFrames: 0,
    startPosition: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    lastPosition: new THREE.Vector3(),
    lastTarget: new THREE.Vector3(),
  });
  const initialized = useRef(false);
  const previousPreset = useRef<CameraPreset>(preset);
  const previousSequence = useRef(cameraSequence);
  const previousSelection = useRef<string | null>(selectedEntity?.id ?? null);
  const previousInterior = useRef<string | null>(null);
  const previousInteriorFrame = useRef<InteriorCameraRequest | null>(null);
  const interiorCommand = useCommercialMapStore(state => state.interiorViewCommand);
  const consumedInteriorCommand = useRef(0);
  const consumedPublicCompanyFocus = useRef<number | null>(null);
  const interiorOverview = useRef<'vertical' | 'horizontal' | null>(null);
  const interiorOrbitScratch = useRef({ from: new THREE.Spherical(), to: new THREE.Spherical(), offset: new THREE.Vector3() });
  const previousSegment = useRef(activeSegment?.id ?? null);
  const previousDetailsLayout = useRef(activePanel === 'details');
  const previousParking = useRef({
    active: parkingActive,
    sequence: parkingCameraSequence,
    blockId: selectedParkingBlockId,
    spaceId: selectedParkingSpaceId,
    view: parkingCameraView,
  });
  const returnView = useRef(parkStore.getState().interiorReturnView);
  const interiorReturnLens = useRef<CameraLensState | null>(null);
  const previousViewportSize = useRef({ width: size.width, height: size.height });
  const resizeRefitTimer = useRef<number | null>(null);
  const pendingResizeRefit = useRef(false);
  const preserveManualView = useRef(false);
  const horizonShift = useRef(0);
  const resizeRefitSuppressedUntil = useRef(0);
  const resizeRefitView = useRef<() => void>(() => undefined);
  const suppressNextDetailsRefit = useRef(false);
  const lunarReturnBoundsSignature = useRef('');
  const lunarPath = useRef<LunarCameraPathState>({
    active: false,
    returning: false,
    sequence: -1,
    returnSequence: -1,
    startedAt: 0,
    returnStartedAt: 0,
    lastPhase: 'idle',
    snapshot: null,
    anchor: new THREE.Vector3(),
    mapTarget: new THREE.Vector3(),
    outward: new THREE.Vector3(0, 0, 1),
    side: new THREE.Vector3(1, 0, 0),
    exteriorPosition: new THREE.Vector3(),
    exteriorTarget: new THREE.Vector3(),
    chasePosition: new THREE.Vector3(),
    chaseTarget: new THREE.Vector3(),
    completionPosition: new THREE.Vector3(),
    completionTarget: new THREE.Vector3(),
    finalPosition: new THREE.Vector3(),
    finalTarget: new THREE.Vector3(),
    returnPosition: new THREE.Vector3(),
    returnTarget: new THREE.Vector3(),
    returnQuaternion: new THREE.Quaternion(),
    returnFov: 38,
    returnNear: 0.05,
    returnFar: 720,
    returnZoom: 1,
    returnExposure: COMMERCIAL_MAP_ENVIRONMENT_CONFIG.toneMappingExposure,
    rocketHeight: APOLLO_XIV_LAYOUT.minimumHeight,
    exteriorDistance: 6,
    exteriorSideOffset: 2,
    exteriorHeightRatio: 1.35,
    exteriorTargetHeightRatio: 0.5,
    chaseDistance: 4,
    chaseSideOffset: 1.5,
    exteriorFov: 38,
    chaseFov: 40,
    finalFov: 38,
  });
  const lunarScratch = useRef({
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
    fromPosition: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    fromQuaternion: new THREE.Quaternion(),
    toQuaternion: new THREE.Quaternion(),
    matrix: new THREE.Matrix4(),
    up: new THREE.Vector3(0, 1, 0),
    motion: {
      phase: 'idle',
      altitude: 0,
      thrust: 0,
      groundLight: 0,
      vibration: 0,
      ascentProgress: 0,
    } as LunarLaunchMotionSample,
  });
  const cameraScratch = useRef({
    targetBeforeClamp: new THREE.Vector3(),
    targetShift: new THREE.Vector3(),
    interiorTarget: new THREE.Vector3(),
  });
  const cameraDiagnosticsAt = useRef(0);
  const clampCameraTarget = useCallback((
    target: THREE.Vector3,
    position: THREE.Vector3,
    distance: number,
    maximumDistance: number,
  ) => {
    if (interiorEntity) {
      const bounds = interiorFrame?.panBounds;
      if (!bounds) return;
      clampInteriorPan(position, target, bounds, cameraScratch.current.interiorTarget, cameraScratch.current.targetShift);
      return;
    }
    const framingExtent = parkingActive
      ? parkingFramingExtent
      : miranteExtent ?? segmentExtent ?? extent;
    const panExtent = parkingActive || isolatedArea || miranteExtent || segmentExtent
      ? framingExtent
      : navigationExtent;
    const snapExtent = framingExtent;
    const margin = isolatedArea
      ? Math.max(1.6, framingExtent.diagonal * 0.035)
      : Math.max(3, framingExtent.diagonal * 0.08);
    const boundaryStart = maximumDistance * 0.72;
    const boundaryRange = Math.max(0.001, maximumDistance - boundaryStart);
    const rawBoundaryProgress = THREE.MathUtils.clamp(
      (distance - boundaryStart) / boundaryRange,
      0,
      1,
    );
    const boundaryProgress = rawBoundaryProgress * rawBoundaryProgress
      * (3 - 2 * rawBoundaryProgress);
    const targetSlack = Math.max(
      1.5,
      Math.hypot(snapExtent.width, snapExtent.depth) * 0.018,
    );
    const minimumX = THREE.MathUtils.lerp(
      panExtent.minX - (panExtent === navigationExtent ? 0 : margin),
      snapExtent.centerX - targetSlack,
      boundaryProgress,
    );
    const maximumX = THREE.MathUtils.lerp(
      panExtent.maxX + (panExtent === navigationExtent ? 0 : margin),
      snapExtent.centerX + targetSlack,
      boundaryProgress,
    );
    const minimumZ = THREE.MathUtils.lerp(
      panExtent.minZ - (panExtent === navigationExtent ? 0 : margin),
      snapExtent.centerZ - targetSlack,
      boundaryProgress,
    );
    const maximumZ = THREE.MathUtils.lerp(
      panExtent.maxZ + (panExtent === navigationExtent ? 0 : margin),
      snapExtent.centerZ + targetSlack,
      boundaryProgress,
    );
    const targetMinimumY = miranteSelected ? -framingExtent.maxHeight * 1.2 : 0;
    const targetMaximumY = THREE.MathUtils.lerp(
      framingExtent.maxHeight * 2 + 4,
      Math.max(1, framingExtent.maxHeight * 0.55),
      boundaryProgress,
    );
    const scratch = cameraScratch.current;
    scratch.targetBeforeClamp.copy(target);
    target.set(
      THREE.MathUtils.clamp(target.x, minimumX, maximumX),
      THREE.MathUtils.clamp(target.y, targetMinimumY, targetMaximumY),
      THREE.MathUtils.clamp(target.z, minimumZ, maximumZ),
    );
    scratch.targetShift.subVectors(target, scratch.targetBeforeClamp);
    if (scratch.targetShift.lengthSq() > 0) position.add(scratch.targetShift);
  }, [
    extent,
    isolatedArea,
    interiorEntity,
    interiorFrame,
    miranteExtent,
    miranteSelected,
    parkingActive,
    parkingFramingExtent,
    navigationExtent,
    segmentExtent,
  ]);
  const clampQueuedCameraPose = useCallback((
    minDistance = controlsMinimumDistance,
    maxDistance = controlsMaximumDistance,
    clampTarget = true,
  ) => {
    if (clampTarget) {
      clampCameraTarget(
        targetLookAt.current,
        targetPosition.current,
        targetPosition.current.distanceTo(targetLookAt.current),
        maxDistance,
      );
    }
    const clamped = clampCommercialMapCameraPosition({
      position: targetPosition.current.toArray() as [number, number, number],
      target: targetLookAt.current.toArray() as [number, number, number],
      minDistance,
      maxDistance,
    });
    targetPosition.current.set(...clamped.position);
    const scratch = transitionScratch.current;
    scratch.direction.subVectors(targetPosition.current, targetLookAt.current);
    scratch.spherical.setFromVector3(scratch.direction);
    scratch.spherical.phi = THREE.MathUtils.clamp(scratch.spherical.phi, desiredAngles.minPolarAngle, desiredAngles.maxPolarAngle);
    scratch.spherical.theta = THREE.MathUtils.clamp(scratch.spherical.theta, desiredAngles.minAzimuthAngle, desiredAngles.maxAzimuthAngle);
    targetPosition.current.copy(targetLookAt.current).add(scratch.direction.setFromSpherical(scratch.spherical));
    return clamped.distance;
  }, [
    clampCameraTarget,
    controlsMaximumDistance,
    controlsMinimumDistance,
    desiredAngles,
  ]);
  const clampLunarSnapshot = useCallback((snapshot: LunarCameraSnapshot) => {
    const position = snapshot.position.clone();
    const target = snapshot.target.clone();
    clampCameraTarget(
      target,
      position,
      position.distanceTo(target),
      controlsMaximumDistance,
    );
    const clamped = clampCommercialMapCameraPosition({
      position: position.toArray() as [number, number, number],
      target: target.toArray() as [number, number, number],
      minDistance: controlsMinimumDistance,
      maxDistance: controlsMaximumDistance,
    });
    snapshot.position.set(...clamped.position);
    snapshot.target.copy(target);
    snapshot.near = resolveCommercialMapCameraNearPlane(
      clamped.distance,
      snapshot.position.y,
    );
    snapshot.far = cameraFarPlane;
    return snapshot;
  }, [
    cameraFarPlane,
    clampCameraTarget,
    controlsMaximumDistance,
    controlsMinimumDistance,
  ]);
  const writeCameraDiagnostics = useCallback((force = false) => {
    if (!commercialMapDiagnosticsEnabled || !(camera instanceof THREE.PerspectiveCamera)) return;
    const now = typeof performance === 'undefined' ? Date.now() : performance.now();
    if (!force && now - cameraDiagnosticsAt.current < 90) return;
    cameraDiagnosticsAt.current = now;
    const target = controlsRef.current?.target ?? targetLookAt.current;
    gl.domElement.dataset.commercialMapCameraDiagnostics = JSON.stringify({
      position: camera.position.toArray().map((value) => Number(value.toFixed(4))),
      target: target.toArray().map((value) => Number(value.toFixed(4))),
      quaternion: camera.quaternion.toArray().map((value) => Number(value.toFixed(6))),
      controlsEnabled: controlsRef.current?.enabled,
      interiorEntityId: interiorEntity?.id ?? null,
      fov: camera.fov,
      zoom: camera.zoom,
      viewOffset: readContextualCameraViewOffset(camera),
      near: Number(camera.near.toFixed(5)),
      far: Number(camera.far.toFixed(3)),
      distance: Number(camera.position.distanceTo(target).toFixed(4)),
      minDistance: Number(appliedControlLimits.minDistance.toFixed(4)),
      maxDistance: Number(appliedControlLimits.maxDistance.toFixed(4)),
      desiredMinDistance: Number(effectiveControlsMinimumDistance.toFixed(4)),
      desiredMaxDistance: Number(effectiveControlsMaximumDistance.toFixed(4)),
      calculatedMaxDistance: Number(cameraDistanceBounds.maxDistance.toFixed(4)),
      navigationBounds: navigationExtent,
      boundingSphereRadius: Number(cameraDistanceBounds.boundingSphereRadius.toFixed(4)),
      viewport: {
        width: size.width,
        height: size.height,
        aspect: Number((size.width / Math.max(size.height, 1)).toFixed(5)),
        dpr: gl.getPixelRatio(),
      },
    });
  }, [
    appliedControlLimits.maxDistance,
    appliedControlLimits.minDistance,
    camera,
    cameraDistanceBounds.boundingSphereRadius,
    cameraDistanceBounds.maxDistance,
    effectiveControlsMaximumDistance,
    effectiveControlsMinimumDistance,
    gl,
    interiorEntity,
    navigationExtent,
    size.height,
    size.width,
  ]);
  const startCameraMove = useCallback((
    minDistance = controlsMinimumDistance,
    maxDistance = controlsMaximumDistance,
    clampTarget = true,
    nextLens: Partial<CameraLensState> = {},
    source = 'navigation',
    presentOnNextFrame = false,
  ) => {
      if (
        sceneSoyHarvestCameraOwned() ||
        sceneChristmasCameraOwned() ||
        performance.now() -
          Math.max(soyRestoredAt.current, christmasRestoredAt.current) <
          300 ||
        (useSceneVisitStore.getState().enabled &&
          !parkStore.getState().interiorEntityId) ||
        performance.now() - visitRestoredAt.current < 300
      )
        return;
    if (replayRef.current && source !== 'timeline') return;
    if ((source === 'viewport-limits' || source === 'safety-limits') && performance.now() - replayRestoreAt.current < COMMERCIAL_MAP_MANUAL_NAVIGATION_REFIT_SUPPRESSION_MS) return;
    if (source !== 'park-horizon' && source !== 'panel-layout') horizonShift.current = 0;
    if (source !== 'panel-layout') clampQueuedCameraPose(minDistance, maxDistance, clampTarget);
    const controls = controlsRef.current;
    if ((publicPolicy || source === 'public-restore') && !initialized.current && camera instanceof THREE.PerspectiveCamera) {
      camera.position.copy(targetPosition.current);
      camera.lookAt(targetLookAt.current);
      if (controls) { controls.target.copy(targetLookAt.current); controls.update(); }
      camera.fov = nextLens.fov ?? 38; camera.near = nextLens.near ?? camera.near; camera.far = nextLens.far ?? camera.far; camera.zoom = nextLens.zoom ?? 1;
      applyContextualCameraViewOffset(camera, size.width, size.height, nextLens.viewOffset);
      camera.updateProjectionMatrix();
      setAppliedControlLimits({ minDistance, maxDistance });
      setCameraNavigating(false);
      writeCameraDiagnostics(true);
      invalidate();
      return;
    }
    const currentTarget = controls?.target ?? targetLookAt.current;
    const currentDistance = camera.position.distanceTo(currentTarget);
    const scratch = transitionScratch.current;
    scratch.spherical.setFromVector3(scratch.direction.subVectors(camera.position, currentTarget));
    setAppliedAngles(expandCommercialMapControlAngles(
      desiredAngles,
      scratch.spherical.phi,
      scratch.spherical.theta,
    ));
    setAppliedControlLimits((previous) => ({
      minDistance: Math.min(previous.minDistance, minDistance, currentDistance),
      maxDistance: Math.max(previous.maxDistance, maxDistance, currentDistance),
    }));
    if (camera instanceof THREE.PerspectiveCamera) {
      const transition = cameraTransition.current;
      transition.active = true;
      transition.sequence += 1;
      transition.source = source;
      transition.startedAt = typeof performance === 'undefined' ? Date.now() : performance.now();
      transition.fromPosition.copy(camera.position);
      transition.fromTarget.copy(currentTarget);
      transition.fromQuaternion.copy(camera.quaternion);
      if (controls) {
        // Drain residual OrbitControls damping without changing the visible pose.
        controls.enabled = false;
        controls.enableDamping = false;
        controls.update();
        camera.position.copy(transition.fromPosition);
        controls.target.copy(transition.fromTarget);
        camera.quaternion.copy(transition.fromQuaternion);
      }
      transition.fromLens = {
        fov: camera.fov,
        near: camera.near,
        far: camera.far,
        zoom: camera.zoom,
        viewOffset: readContextualCameraViewOffset(camera),
      };
      transition.toPosition.copy(targetPosition.current);
      transition.toTarget.copy(targetLookAt.current);
      transitionScratch.current.matrix.lookAt(
        transition.toPosition,
        transition.toTarget,
        transitionScratch.current.up,
      );
      transition.toQuaternion.setFromRotationMatrix(transitionScratch.current.matrix);
      transition.toLens = {
        fov: nextLens.fov ?? camera.fov,
        near: nextLens.near ?? resolveCommercialMapCameraNearPlane(
          transition.toPosition.distanceTo(transition.toTarget),
          transition.toPosition.y,
        ),
        far: nextLens.far ?? cameraFarPlane,
        zoom: nextLens.zoom ?? camera.zoom,
        viewOffset: nextLens.viewOffset ?? readContextualCameraViewOffset(camera),
      };
      const travel = transition.fromPosition.distanceTo(transition.toPosition)
        + transition.fromTarget.distanceTo(transition.toTarget) * 0.65;
      transition.durationMs = presentOnNextFrame ? 0 : resolveCameraTransitionDuration(
        travel,
        typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
      );
      if (source.startsWith('interior-view:') || source.startsWith('interior-sale:')) transition.durationMs = Math.min(320, transition.durationMs);
      gl.domElement.dataset.commercialMapCameraTransition = JSON.stringify({
        status: 'running',
        source,
        sequence: transition.sequence,
        startedAt: Number(transition.startedAt.toFixed(2)),
        durationMs: Number(transition.durationMs.toFixed(2)),
      });
    }
    if (controls) controls.enabled = false;
    navigation.current.active = false;
    navigation.current.navigating = false;
    navigation.current.settling = false;
    setTransitionControlsLocked(true);
    setCameraNavigating(true);
    preserveManualView.current = false;
    animating.current = true;
    invalidate();
    },
    [
      camera,
    cameraFarPlane,
    publicPolicy,
    size.width,
    size.height,
    clampQueuedCameraPose,
    controlsMaximumDistance,
    controlsMinimumDistance,
    desiredAngles,
    gl,
    invalidate,
    setCameraNavigating,
    writeCameraDiagnostics,
    visitRestoredAt,
    soyRestoredAt,
      christmasRestoredAt,
      parkStore,
      sceneChristmasCameraOwned,
      sceneSoyHarvestCameraOwned,
      useSceneVisitStore,
    ],
  );

  const cancelCameraTransition = useCallback(
    (preserveView = true) => {
      if (sceneSoyHarvestCameraOwned() || sceneChristmasCameraOwned()) return;
    const transition = cameraTransition.current;
    if (!transition.active) return;
    transition.active = false;
    animating.current = false;
    const controls = controlsRef.current;
    if (controls) {
      // Quaternion and target interpolation need not have the same intermediate
      // look ray. Align the orbit pivot before yielding to the first gesture.
      const handoff = prepareOrbitControlsForTransitionHandoff(
        camera,
        controls,
        desiredAngles,
        effectiveControlsMinimumDistance,
        effectiveControlsMaximumDistance,
        transitionScratch.current,
      );
      setAppliedAngles(handoff.angles);
      setAppliedControlLimits(handoff.limits);
      if (!lunarCameraLockedRef.current) {
        controls.enabled = true;
        controls.enableDamping = true;
        controls.enablePan = interiorFrame?.enablePan ?? true;
        controls.enableRotate = interiorFrame?.enableRotate ?? true;
        controls.enableZoom = true;
        controls.zoomToCursor = interiorFrame?.zoomToCursor ?? !miranteSelected;
      }
    }
    targetPosition.current.copy(camera.position);
    targetLookAt.current.copy(controls?.target ?? targetLookAt.current);
    if (preserveView) preserveManualView.current = true;
    navigation.current.active = false;
    navigation.current.navigating = false;
    navigation.current.settling = false;
    setTransitionControlsLocked(false);
    setCameraNavigating(false);
    gl.domElement.dataset.commercialMapCameraTransition = JSON.stringify({
      status: 'cancelled',
      sequence: transition.sequence,
      cancelledAt: Number((typeof performance === 'undefined' ? Date.now() : performance.now()).toFixed(2)),
    });
    invalidate();
    },
    [
      camera,
    desiredAngles,
    effectiveControlsMaximumDistance,
    effectiveControlsMinimumDistance,
    gl,
    interiorFrame,
    invalidate,
    miranteSelected,
      setCameraNavigating,
      sceneChristmasCameraOwned,
      sceneSoyHarvestCameraOwned,
    ],
  );

  useLayoutEffect(() => {
    if (!timelineViewReader) return;
    timelineViewReader.current = () => controlsRef.current && camera instanceof THREE.PerspectiveCamera
      ? captureTimelineView(camera, controlsRef.current) : null;
    return () => { timelineViewReader.current = null; };
  }, [camera, timelineViewReader]);

  // Only the replay session owns these commands. Callbacks read the newest
  // viewport without reacquiring the camera or replacing the saved entry pose.
  const replayCamera = useRef({
    cancelCameraTransition,
    startCameraMove,
    size,
    controlsMaximumDistance,
    controlsMinimumDistance,
  });
  replayCamera.current = {
    cancelCameraTransition,
    startCameraMove,
    size,
    controlsMaximumDistance,
    controlsMinimumDistance,
  };
  useLayoutEffect(() => {
    const controls = controlsRef.current;
    if (!replay || !controls || !(camera instanceof THREE.PerspectiveCamera)) return;
    const { position, quaternion, target, lens, limits, angles } = replay.entryView ?? captureTimelineView(camera, controls);
    const eventsEnabled = getScene().events.enabled;
    setEvents({ enabled: false });
    replayCamera.current.cancelCameraTransition();
    stopCommercialMapOrbitMotion(camera, controls);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const interrupt = () => replay.pause();
    const element = controls.domElement ?? gl.domElement;
    element.addEventListener('pointerdown', interrupt, true);
    element.addEventListener('wheel', interrupt, { capture: true, passive: true });
    const unsubscribe = replay.store.subscribe((state, previous) => {
      if (!state.playing || state.fixed || reduced.matches) {
        if (cameraTransition.current.source === 'timeline') replayCamera.current.cancelCameraTransition();
        return;
      }
      if (!state.camera || state.frame === previous.frame || !state.frame) return;
      const points = state.frame.polygons
        .filter((p) => state.camera === 'all' || p.sector === state.camera)
        .flatMap((p) => p.shape.rings[0].map((position) => ({ position, height: p.shape.height })));
      if (!points.length) return;
      const bounds = getSceneExtent([], points);
      const direction = new THREE.Vector3(0.28, 0.95, 0.42).normalize();
      const { size, controlsMinimumDistance, controlsMaximumDistance, startCameraMove } = replayCamera.current;
      const distance = fitDistanceForDirection(
        bounds,
        camera.fov,
        size.width / Math.max(1, size.height),
        direction,
        1.16,
      );
      targetLookAt.current.set(bounds.centerX, 0, bounds.centerZ);
      targetPosition.current.copy(targetLookAt.current).addScaledVector(direction, Math.max(8, distance));
      startCameraMove(
        controlsMinimumDistance,
        controlsMaximumDistance,
        true,
        { zoom: 1, viewOffset: undefined },
        'timeline',
      );
    });
    return () => {
      unsubscribe();
      replayRestoreAt.current = performance.now();
      element.removeEventListener('pointerdown', interrupt, true);
      element.removeEventListener('wheel', interrupt, true);
      replayCamera.current.cancelCameraTransition();
      stopCommercialMapOrbitMotion(camera, controls);
      Object.assign(controls, limits, angles);
      setAppliedControlLimits(limits);
      setAppliedAngles(angles);
      camera.position.copy(position);
      controls.target.copy(target);
      controls.update();
      camera.quaternion.copy(quaternion);
      Object.assign(camera, lens);
      camera.updateProjectionMatrix();
      targetPosition.current.copy(position);
      targetLookAt.current.copy(target);
      preserveManualView.current = true;
      resizeRefitSuppressedUntil.current = Date.now() + COMMERCIAL_MAP_MANUAL_NAVIGATION_REFIT_SUPPRESSION_MS;
      setEvents({ enabled: eventsEnabled });
      invalidate();
    };
  }, [replay, camera, gl, getScene, setEvents, invalidate]);

  useEffect(() => {
    const interruptTransition = () => cancelCameraTransition(true);
    // drei may connect controls to the outer R3F event div, not the canvas.
    const element = controlsRef.current?.domElement ?? gl.domElement;
    element.addEventListener('pointerdown', interruptTransition, true);
    element.addEventListener('wheel', interruptTransition, { capture: true, passive: true });
    return () => {
      element.removeEventListener('pointerdown', interruptTransition, true);
      element.removeEventListener('wheel', interruptTransition, true);
    };
  }, [cancelCameraTransition, gl]);

  useEffect(() => {
    let pausedAt: number | null = null;
    const handleVisibility = () => {
      const now = performance.now();
      if (document.hidden || !isCommercialMapPresentationVisible(gl)) {
        pausedAt ??= now;
        return;
      }
      if (pausedAt !== null) {
        const pausedSince = pausedAt;
        // A real geometry update can start a newer transition while covered.
        // Pause only that transition's own hidden interval, never its future.
        const resumeStart = (startedAt: number) => startedAt + Math.max(0, now - Math.max(pausedSince, startedAt));
        if (cameraTransition.current.active) cameraTransition.current.startedAt = resumeStart(cameraTransition.current.startedAt);
        if (lunarPath.current.active) {
          lunarPath.current.startedAt = resumeStart(lunarPath.current.startedAt);
          const startedAt = parkStore.getState().lunarLaunchStartedAt;
          if (startedAt !== null)
            parkStore.setState({
              lunarLaunchStartedAt: resumeStart(startedAt),
            });
        }
        if (lunarPath.current.returning) lunarPath.current.returnStartedAt = resumeStart(lunarPath.current.returnStartedAt);
        pausedAt = null;
      }
      invalidate();
    };
    const restoreFrame = () => invalidate();
    document.addEventListener('visibilitychange', handleVisibility);
    gl.domElement.addEventListener(COMMERCIAL_MAP_PRESENTATION_EVENT, handleVisibility);
    window.addEventListener('pageshow', restoreFrame);
    gl.domElement.addEventListener('webglcontextrestored', restoreFrame);
    handleVisibility();
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      gl.domElement.removeEventListener(COMMERCIAL_MAP_PRESENTATION_EVENT, handleVisibility);
      window.removeEventListener('pageshow', restoreFrame);
      gl.domElement.removeEventListener('webglcontextrestored', restoreFrame);
    };
  }, [gl, invalidate, parkStore]);

  const enforceDesiredCameraLimits = useCallback(() => {
    if (sceneSoyHarvestCameraOwned() || sceneChristmasCameraOwned())
      return false;
    if (
      useSceneVisitStore.getState().enabled &&
      !parkStore.getState().interiorEntityId
    )
      return false;
    const controls = controlsRef.current;
    const currentTarget = controls?.target ?? targetLookAt.current;
    targetPosition.current.copy(camera.position);
    targetLookAt.current.copy(currentTarget);
    clampQueuedCameraPose(
      effectiveControlsMinimumDistance,
      effectiveControlsMaximumDistance,
    );
    const needsMotion = camera.position.distanceTo(targetPosition.current) > 0.0001
      || currentTarget.distanceTo(targetLookAt.current) > 0.0001;
    if (needsMotion) {
      startCameraMove(effectiveControlsMinimumDistance, effectiveControlsMaximumDistance, true, interiorFrame ?? {}, 'safety-limits');
      preserveManualView.current = true;
      return true;
    }
    setAppliedControlLimits({
      minDistance: effectiveControlsMinimumDistance,
      maxDistance: effectiveControlsMaximumDistance,
    });
    setAppliedAngles(desiredAngles);
    return false;
  }, [
    camera,
    clampQueuedCameraPose,
    desiredAngles,
    effectiveControlsMaximumDistance,
    effectiveControlsMinimumDistance,
    interiorFrame,
    startCameraMove,
    parkStore,
    sceneChristmasCameraOwned,
    sceneSoyHarvestCameraOwned,
    useSceneVisitStore,
  ]);

  useEffect(() => {
    if (lunarCameraLockedRef.current || !(camera instanceof THREE.PerspectiveCamera)) return;
    if (sceneSoyHarvestCameraOwned() || sceneChristmasCameraOwned()) return;
    if (
      useSceneVisitStore.getState().enabled &&
      !parkStore.getState().interiorEntityId
    )
      return;
    if (interiorEntity && !interiorFrame) return;
    // The sheet changes viewport aspect before and after R3F commits its mode.
    // Preserve the entry pose until the original viewport has settled.
    if (replayRef.current || performance.now() - replayRestoreAt.current < COMMERCIAL_MAP_MANUAL_NAVIGATION_REFIT_SUPPRESSION_MS) return;
    if (navigation.current.active || navigation.current.settling || (interiorFrame?.pavilion && preserveManualView.current)) {
      const activeTarget = controlsRef.current?.target ?? targetLookAt.current;
      const currentDistance = camera.position.distanceTo(activeTarget);
      setAppliedControlLimits((previous) => ({
        minDistance: Math.min(
          previous.minDistance,
          effectiveControlsMinimumDistance,
          currentDistance,
        ),
        maxDistance: Math.max(
          previous.maxDistance,
          effectiveControlsMaximumDistance,
          currentDistance,
        ),
      }));
      invalidate();
      return;
    }
    if (animating.current) {
      invalidate();
      return;
    }
    const activeTarget = controlsRef.current?.target ?? targetLookAt.current;
    const desiredTarget = activeTarget.clone();
    const desiredPosition = camera.position.clone();
    clampCameraTarget(
      desiredTarget,
      desiredPosition,
      desiredPosition.distanceTo(desiredTarget),
      effectiveControlsMaximumDistance,
    );
    const clamped = clampCommercialMapCameraPosition({
      position: desiredPosition.toArray() as [number, number, number],
      target: desiredTarget.toArray() as [number, number, number],
      minDistance: effectiveControlsMinimumDistance,
      maxDistance: effectiveControlsMaximumDistance,
    });
    const targetWasClamped = desiredTarget.distanceTo(activeTarget) > 0.0001;
    if (clamped.wasClamped || targetWasClamped) {
      const currentDistance = camera.position.distanceTo(activeTarget);
      setAppliedControlLimits((previous) => ({
        minDistance: Math.min(
          previous.minDistance,
          effectiveControlsMinimumDistance,
          currentDistance,
        ),
        maxDistance: Math.max(
          previous.maxDistance,
          effectiveControlsMaximumDistance,
          currentDistance,
        ),
      }));
      targetPosition.current.set(...clamped.position);
      targetLookAt.current.copy(desiredTarget);
      startCameraMove(effectiveControlsMinimumDistance, effectiveControlsMaximumDistance, true, interiorFrame ?? {}, 'viewport-limits');
      preserveManualView.current = true;
    } else if (!animating.current) {
      setAppliedControlLimits({
        minDistance: effectiveControlsMinimumDistance,
        maxDistance: effectiveControlsMaximumDistance,
      });
    }
    invalidate();
  }, [
    camera,
    cameraFarPlane,
    clampCameraTarget,
    effectiveControlsMaximumDistance,
    effectiveControlsMinimumDistance,
    interiorEntity,
    interiorFrame,
    invalidate,
    startCameraMove,
    parkStore,
    sceneChristmasCameraOwned,
    sceneSoyHarvestCameraOwned,
    useSceneVisitStore,
  ]);

  const queuePreset = useCallback((nextPreset: CameraPreset) => {
    setParkingControlLimits(null);
    const perspective = camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(size.height, 1);
    const config = CAMERA_PRESETS[nextPreset];
    const hydrologicalPortraitOverview = hydrologicalModeActive
      && nextPreset === 'overview'
      && isCommercialMapHydrologicalPortraitViewport(size.width, size.height);
    const useFullExtent = nextPreset === 'overview'
      || nextPreset === 'top'
      || nextPreset === 'isometric'
      || nextPreset === 'exporural';
    const lookAt = useFullExtent
      ? new THREE.Vector3(extent.centerX, Math.min(extent.maxHeight * 0.12, 1.2), extent.centerZ)
      : new THREE.Vector3(...config.target);
    const configuredDirection = new THREE.Vector3(...config.position).sub(new THREE.Vector3(...config.target));
    const direction = nextPreset === 'overview'
      ? new THREE.Vector3(...(
          hydrologicalPortraitOverview
            ? COMMERCIAL_MAP_HYDROLOGICAL_PORTRAIT_DIRECTION
            : [0.04, 0.72, 0.69] as const
        ))
      : nextPreset === 'top'
        ? new THREE.Vector3(...COMMERCIAL_MAP_TOP_DIRECTION)
        : nextPreset === 'isometric'
          ? new THREE.Vector3(0.64, 0.58, 0.64)
          : configuredDirection;
    direction.normalize();
    const fullDistance = fitDistanceForDirection(
      extent,
      perspective.fov || 38,
      aspect,
      direction,
      nextPreset === 'top'
        ? 1.08
        : nextPreset === 'isometric'
          ? 0.92
          : nextPreset === 'exporural'
            ? 1.02
            : hydrologicalPortraitOverview
              ? COMMERCIAL_MAP_HYDROLOGICAL_PORTRAIT_FIT_PADDING
              : 1.1,
    );
    const focusScale = nextPreset === 'quadra-r'
      ? 0.62
      : nextPreset === 'quadra-s'
        ? 0.48
        : nextPreset === 'semear'
          ? 0.28
          : 1;
    const publicParkScale = publicPolicy?.mode === 'public-park' && nextPreset === 'overview' ? (aspect < 1 ? .88 : .80) : 1;
    const distance = Math.max(11, fullDistance * focusScale * publicParkScale);
    if (hydrologicalPortraitOverview) {
      const horizontalDirection = new THREE.Vector3(direction.x, 0, direction.z).normalize();
      lookAt.addScaledVector(
        horizontalDirection,
        resolveCommercialMapHydrologicalPortraitTargetShift(extent.diagonal),
      );
    }
    targetLookAt.current.copy(lookAt);
    targetPosition.current.copy(lookAt).add(direction.multiplyScalar(distance));
    const contextualLens = fitCameraAboveContextualPanel(
      targetPosition.current, targetLookAt.current, size.width, size.height,
      readContextualViewportInsets(gl.domElement), cameraDistanceBounds.maxDistance,
    );
    startCameraMove(
      cameraDistanceBounds.minDistance,
      cameraDistanceBounds.maxDistance,
      true,
      { fov: 38, near: Math.max(0.05, distance / 1600), far: cameraFarPlane, ...contextualLens },
      `preset:${nextPreset}`,
    );
  }, [
    camera,
    cameraDistanceBounds.maxDistance,
    cameraDistanceBounds.minDistance,
    cameraFarPlane,
    extent,
    gl,
    hydrologicalModeActive,
    publicPolicy,
    size.height,
    size.width,
    startCameraMove,
  ]);

  const queueSelection = useCallback((entity: MapEntity) => {
    setParkingControlLimits(null);
    const perspective = camera as THREE.PerspectiveCamera;
    const foodPosition = gastronomyPointPosition(entity);
    const entityExtent = foodPosition ? getSceneExtent([entity]) : getEntityExtent(entity, pavilion5ExteriorLift);
    const focusProfile = focusProfileForEntity(entity);
    const landmarkKind = resolveStrategicLandmarkKind(entity);
    const compactHeadquarters = landmarkKind === 'fenasoja-headquarters';
    const hasDetailsPanel = activePanel === 'details';
    const sidePanelLayout = hasDetailsPanel && size.width > 900;
    const panelWidth = sidePanelLayout ? Math.min(380, size.width * 0.54) : 0;
    const usableWidth = Math.max(size.width - panelWidth, size.width * 0.48);
    const contextualInsets = { ...readContextualViewportInsets(gl.domElement), left: 0, right: 0 };
    // Fit B12 against the visible height and width independently. Expanding the
    // whole pose for the phone sheet makes an already width-limited house smaller.
    const heightRatio = compactHeadquarters
      ? Math.max(0.22, 1 - (contextualInsets.top + contextualInsets.bottom) / Math.max(size.height, 1))
      : 1;
    const aspect = usableWidth / Math.max(size.height * heightRatio, 1);
    const fov = perspective.fov || 38;
    const visibleFov = THREE.MathUtils.radToDeg(2 * Math.atan(
      Math.tan(THREE.MathUtils.degToRad(fov) / 2) * heightRatio,
    ));
    const compactSidePanelMirante = landmarkKind === 'mirante-pavilion'
      && panelWidth > 0
      && usableWidth < 420;
    const truck = landmarkKind === 'chopp-truck' ? resolveChoppTruckTransform(entity) : null;
    const aimHeight = entityExtent.maxHeight * (truck ? 0.48 : compactHeadquarters ? 0.45 : 0.28);
    const entityCenter = foodPosition ? new THREE.Vector3(foodPosition[0], foodPosition[1] + 0.68, foodPosition[2]) : new THREE.Vector3(
      truck?.center[0] ?? entityExtent.centerX,
      (truck?.ground ?? entity.geometry.elevation) + aimHeight,
      truck?.center[1] ?? entityExtent.centerZ,
    );
    const currentTarget = controlsRef.current?.target ?? targetLookAt.current;
    const direction = camera.position.clone().sub(currentTarget);
    if (direction.lengthSq() < 0.01) direction.set(0.7, 0.75, 0.8);
    direction.normalize();
    const compactStage = landmarkKind === 'lactalis-cultural-stage';
    const landmarkFocusDirection = strategicLandmarkFocusDirection(entity);
    if (landmarkFocusDirection) {
      const deterministicDirection = new THREE.Vector3(...landmarkFocusDirection).normalize();
      if (truck || landmarkKind === 'mirante-pavilion' || compactStage || compactHeadquarters) {
        direction.copy(deterministicDirection);
      } else {
        // Preserve some spatial continuity when selecting from a manual view.
        direction.lerp(deterministicDirection, 0.92).normalize();
      }
    }
    const minimumFocusDistance = compactStage ? LACTALIS_STAGE_LAYOUT.camera.minimumDistance
      : compactHeadquarters ? 1.5
      : truck ? CHOPP_TRUCK_SITE.minimumCameraDistance
      : undefined;
    const minimumDirectionY = compactStage && aspect < 0.72
      ? LACTALIS_STAGE_LAYOUT.camera.focusPortraitMinimumDirectionY
      : focusProfile.minimumDirectionY;
    direction.y = Math.max(direction.y, minimumDirectionY);
    direction.normalize();
    const fittedDistance = fitDistanceForDirection(
      entityExtent,
      visibleFov,
      aspect,
      direction,
      focusProfile.fitPadding,
      minimumFocusDistance,
      compactHeadquarters ? aimHeight : undefined,
    );
    const structureMinimumDistance = truck ? CHOPP_TRUCK_SITE.minimumCameraDistance
      : compactStage ? LACTALIS_STAGE_LAYOUT.camera.minimumDistance : compactHeadquarters ? 1.5 : Math.max(10, extent.diagonal * focusProfile.minDistanceRatio);
    const structureDistance = Math.max(fittedDistance, compactStage ? LACTALIS_STAGE_LAYOUT.camera.focusedDistance : extent.diagonal * focusProfile.contextRatio);
    const fittedSelectionDistance = THREE.MathUtils.clamp(
      foodPosition ? fittedDistance : structureDistance,
      foodPosition ? Math.max(8, controlsMinimumDistance) : structureMinimumDistance,
      controlsMaximumDistance,
    );
    const distance = compactSidePanelMirante
      ? fittedSelectionDistance * 1.36
      : fittedSelectionDistance;
    const viewDirection = direction.clone().negate();
    const right = new THREE.Vector3().crossVectors(viewDirection, new THREE.Vector3(0, 1, 0));
    if (right.lengthSq() < 0.0001) right.set(1, 0, 0);
    else right.normalize();
    const horizontalFov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(perspective.fov || 38) / 2) * Math.max(size.width / Math.max(size.height, 1), 0.35));
    const lookAt = entityCenter.clone();
    if (panelWidth > 0) {
      const horizontalShift = distance * Math.tan(horizontalFov / 2) * (panelWidth / Math.max(size.width, 1));
      lookAt.addScaledVector(right, horizontalShift * (compactSidePanelMirante ? 1.04 : 0.72));
    }
    targetLookAt.current.copy(lookAt);
    targetPosition.current.copy(lookAt).add(direction.multiplyScalar(distance));
    // B12 already includes vertical panel space in the frustum fit above.
    const contextualLens = compactHeadquarters
      ? { zoom: 1, viewOffset: contextualCameraViewOffset(size.width, size.height, contextualInsets) }
      : fitCameraAboveContextualPanel(
        targetPosition.current, targetLookAt.current, size.width, size.height,
        contextualInsets, controlsMaximumDistance,
      );
    startCameraMove(
      controlsMinimumDistance,
      controlsMaximumDistance,
      true,
      { fov: 38, near: Math.max(0.035, distance / 1600), far: cameraFarPlane, ...contextualLens },
      `selection:${entity.id}`,
    );
  }, [
    activePanel,
    camera,
    cameraFarPlane,
    controlsMaximumDistance,
    controlsMinimumDistance,
    extent,
    gl,
    pavilion5ExteriorLift,
    size.height,
    size.width,
    startCameraMove,
  ]);

  const queueSegment = useCallback((segment: SegmentFraming, segmentEntities: MapEntity[]) => {
    setParkingControlLimits(null);
    if (segmentEntities.length === 0) {
      queuePreset(preset);
      return;
    }
    const perspective = camera as THREE.PerspectiveCamera;
    const segmentExtent = getSceneExtent(segmentEntities);
    const aspect = size.width / Math.max(size.height, 1);
    const direction = preset === 'top'
      ? new THREE.Vector3(...COMMERCIAL_MAP_TOP_DIRECTION)
      : preset === 'isometric'
        ? new THREE.Vector3(0.64, 0.58, 0.64)
        : new THREE.Vector3(...segment.camera.direction);
    direction.normalize();
    const lookAt = new THREE.Vector3(
      segmentExtent.centerX,
      Math.min(segmentExtent.maxHeight * 0.16, 1.4),
      segmentExtent.centerZ,
    );
    const fittedDistance = fitDistanceForDirection(
      segmentExtent,
      perspective.fov || 38,
      aspect,
      direction,
      segment.camera.padding * (preset === 'top' ? 1.04 : preset === 'isometric' ? 0.96 : 1),
    );
    const distance = THREE.MathUtils.clamp(
      fittedDistance,
      Math.max(10, segmentExtent.diagonal * segment.camera.minDistanceRatio),
      controlsMaximumDistance,
    );
    targetLookAt.current.copy(lookAt);
    targetPosition.current.copy(lookAt).add(direction.multiplyScalar(distance));
    const contextualLens = fitCameraAboveContextualPanel(
      targetPosition.current, targetLookAt.current, size.width, size.height,
      readContextualViewportInsets(gl.domElement), controlsMaximumDistance,
    );
    startCameraMove(
      controlsMinimumDistance,
      controlsMaximumDistance,
      true,
      { fov: 38, near: Math.max(0.04, distance / 1600), far: cameraFarPlane, ...contextualLens },
      `segment:${segment.id}`,
    );
  }, [
    camera,
    cameraFarPlane,
    controlsMaximumDistance,
    controlsMinimumDistance,
    gl,
    preset,
    queuePreset,
    size.height,
    size.width,
    startCameraMove,
  ]);

  const { session: ultraSession, ticket: ultraTicket } = useUltraRequest();
  useLayoutEffect(() => {
    if (!ultraSession || !ultraTicket || publicPolicy || interiorEntity || hydrologicalModeActive || replay) return;
    ultraSession.orient = (direction, shift) => {
      // Optical shift raises the skyline without expanding the park's
      // orbit radius or tilting/scaling the land independently of the lens.
      horizonShift.current = shift;
      const distance = controlsMaximumDistance * .985;
      targetLookAt.current.set(0, .52, 0);
      targetPosition.current.set(...direction).normalize().multiplyScalar(distance).add(targetLookAt.current);
      startCameraMove(controlsMinimumDistance, controlsMaximumDistance, true,
        { fov: 38, near: Math.max(.05, distance / 1600), far: cameraFarPlane, zoom: 1, viewOffset: { x: 0, y: shift } },
        'park-horizon', window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      // The closing layers panel may reframe the lens, never replace this
      // explicit bearing with the previously selected overview preset.
      preserveManualView.current = true;
    };
    return () => { ultraSession.orient = undefined; };
  }, [ultraSession, ultraTicket, publicPolicy, interiorEntity, hydrologicalModeActive, replay,
    controlsMaximumDistance, controlsMinimumDistance, cameraFarPlane, startCameraMove]);

  useLayoutEffect(() => {
    if (ultraTicket || !horizonShift.current || !(camera instanceof THREE.PerspectiveCamera)) return;
    horizonShift.current = 0;
    const lens = contextualCameraViewOffset(size.width, size.height, readContextualViewportInsets(gl.domElement));
    const transition = cameraTransition.current;
    if (transition.active) transition.toLens.viewOffset = lens;
    else applyContextualCameraViewOffset(camera, size.width, size.height, lens);
    invalidate();
  }, [ultraTicket, camera, gl, size.width, size.height, invalidate]);

  // Inspeção de venda: enquadra as geometrias reais (lotes externos + pavilhões)
  // pelo mesmo voo único do CameraRig; um novo pedido substitui o anterior.
  const saleFrameSequence = useSceneSaleInspectionStore(
    (state) => state.frameSequence,
  );
  const saleFrameEntityIds = useSceneSaleInspectionStore(
    (state) => state.frameEntityIds,
  );
  const lastSaleFrame = useRef(saleFrameSequence);

  const queueParking = useCallback(() => {
    const insets = resolveParkingViewportInsets(size.width, size.height);
    const canvasRect = gl.domElement.getBoundingClientRect();
    const panelRect = gl.domElement.closest('.commercial-map-viewport')
      ?.querySelector<HTMLElement>('[data-parking-inspector]')
      ?.getBoundingClientRect();
    if (panelRect && panelRect.width > 0 && panelRect.height > 0 && canvasRect.height > 0) {
      const useSideClearance = size.width >= 740 && size.height <= 540 && size.width > size.height;
      if (useSideClearance) insets.left = Math.max(insets.left, panelRect.right - canvasRect.left + 12);
      else insets.bottom = Math.max(insets.bottom, canvasRect.bottom - panelRect.top + 12);
    }
    const frame = resolveParkingCameraFrame({
      bounds: parkingFocusBounds,
      view: parkingCameraView,
      viewportWidth: size.width,
      viewportHeight: size.height,
      insets,
    });
    const limits = {
      minDistance: Math.min(frame.minDistance, cameraDistanceBounds.maxDistance),
      maxDistance: cameraDistanceBounds.maxDistance,
    };
    setParkingControlLimits((previous) => (
      previous?.minDistance === limits.minDistance && previous.maxDistance === limits.maxDistance
        ? previous
        : limits
    ));
    const controls = controlsRef.current;
    if (controls) {
      controls.minDistance = limits.minDistance;
      controls.maxDistance = limits.maxDistance;
    }
    targetPosition.current.set(...frame.position);
    targetLookAt.current.set(...frame.target);
    startCameraMove(
      limits.minDistance,
      limits.maxDistance,
      false,
      { fov: frame.fov, near: frame.near, far: Math.max(frame.far, cameraFarPlane), zoom: 1, viewOffset: { x: 0, y: 0 } },
      `parking:${parkingCameraView}`,
    );
  }, [
    cameraDistanceBounds.maxDistance,
    cameraFarPlane,
    gl,
    parkingCameraView,
    parkingFocusBounds,
    size.height,
    size.width,
    startCameraMove,
  ]);

  const queueInterior = useCallback(() => {
    if (!interiorFrame) return;
    // A new floor plan occupies only the destination camera's view. Present its
    // first frame at that pose, then use the usual flights for in-room navigation.
    const enteringPavilion = Boolean(interiorFrame.pavilion)
      && previousInteriorFrame.current?.entityId !== interiorFrame.entityId;
    setParkingControlLimits(null);
    const overview = interiorOverview.current && resolveInteriorView({
      frame: interiorFrame, action: interiorOverview.current, position: camera.position,
      target: controlsRef.current?.target ?? interiorFrame.target, selectedModuleId: null,
      width: size.width, height: size.height, insets: readContextualViewportInsets(gl.domElement),
    });
    if (overview) {
      targetPosition.current.copy(overview.position);
      targetLookAt.current.copy(overview.target);
      startCameraMove(interiorFrame.minDistance, interiorFrame.maxDistance, true, overview, `interior-view:${interiorFrame.entityId}:refit`, enteringPavilion);
      return;
    }
    const inspection = useSceneSaleInspectionStore.getState();
    const saleView = !publicPolicy && inspection.context && resolveSaleInspectionInteriorView({
      frame: interiorFrame, lotIds: inspection.lotIdSet, entityIds: inspection.frameEntityIds,
      width: size.width, height: size.height, insets: readContextualViewportInsets(gl.domElement),
    });
    if (saleView) {
      targetPosition.current.copy(saleView.position);
      targetLookAt.current.copy(saleView.target);
      startCameraMove(interiorFrame.minDistance, interiorFrame.maxDistance, true, saleView, `interior-sale:${interiorFrame.entityId}`, enteringPavilion);
      return;
    }
    targetPosition.current.copy(interiorFrame.position);
    targetLookAt.current.copy(interiorFrame.target);
    const contextualLens = fitCameraAboveContextualPanel(
      targetPosition.current, targetLookAt.current, size.width, size.height,
      readContextualViewportInsets(gl.domElement), interiorFrame.maxDistance,
    );
    startCameraMove(interiorFrame.minDistance, interiorFrame.maxDistance, true, { ...interiorFrame, ...contextualLens }, `interior:${interiorFrame.entityId}`, enteringPavilion);
  }, [
    camera,
    gl,
    interiorFrame,
    publicPolicy,
    size.height,
    size.width,
    startCameraMove,
    useSceneSaleInspectionStore,
  ]);

  const resumeViewport = useRef<{ width: number; height: number } | null>(null);
  resizeRefitView.current = () => {
    if (cinematicBlocksResizeRefit()) return;
    const saved = resumeViewport.current;
    if (saved && saved.width === window.innerWidth && saved.height === window.innerHeight) return;
    // A panel can change the free screen center without changing the user's
    // manually chosen world position, pivot, distance or zoom.
    if (preserveManualView.current) {
      if (!(camera instanceof THREE.PerspectiveCamera)) return;
      const viewOffset = contextualCameraViewOffset(size.width, size.height, readContextualViewportInsets(gl.domElement));
      if (horizonShift.current) viewOffset.y = horizonShift.current;
      const transition = cameraTransition.current;
      // The exterior dock often finishes resizing before the return flight.
      // Reframe its destination lens without freezing an intermediate orbit.
      if (transition.active && (transition.source === 'interior-return' || transition.source === 'park-horizon')) {
        transition.toLens.viewOffset = viewOffset;
        return;
      }
      const current = readContextualCameraViewOffset(camera);
      if (Math.abs(viewOffset.x - current.x) + Math.abs(viewOffset.y - current.y) < 0.001) return;
      targetPosition.current.copy(camera.position);
      targetLookAt.current.copy(controlsRef.current?.target ?? targetLookAt.current);
      startCameraMove(effectiveControlsMinimumDistance, effectiveControlsMaximumDistance, false, { viewOffset }, 'panel-layout');
      preserveManualView.current = true;
      return;
    }
    if (interiorEntity) queueInterior();
    else if (parkingActive) queueParking();
    else if (selectedEntity && !publicPolicy) queueSelection(selectedEntity);
    else if (
      !publicPolicy &&
      useSceneSaleInspectionStore.getState().context &&
      saleFrameEntityIds.size
    ) {
      const targets = exteriorRenderedEntities.filter(entity => saleFrameEntityIds.has(entity.id));
      if (targets.length) queueSegment(PUBLIC_FOCUS_FRAMING, targets);
    }
    else if (publicCompanyFocusEntities.length) queueSegment(PUBLIC_FOCUS_FRAMING, publicCompanyFocusEntities);
    else if (framingSegment) queueSegment(framingSegment, framingSegmentEntities);
    else queuePreset(preset);
  };

  const cancelScheduledResizeRefit = useCallback(() => {
    if (resizeRefitTimer.current === null) return;
    window.clearTimeout(resizeRefitTimer.current);
    resizeRefitTimer.current = null;
  }, []);

  const cancelTransientNavigation = useCallback(() => {
    // Cinematic locks own their timeline and must not be released by an OS
    // gesture cancellation or tab switch. Their visibility pause stays intact.
    if (
      lunarCameraLockedRef.current ||
      sceneSoyHarvestCameraOwned() ||
      sceneChristmasCameraOwned()
    )
      return;
    cancelCameraTransition(true);
    cancelScheduledResizeRefit();
    pendingResizeRefit.current = false;
    navigation.current.active = false;
    navigation.current.navigating = false;
    navigation.current.settling = false;
    navigation.current.stableFrames = 0;
    animating.current = false;
    const controls = controlsRef.current;
    if (controls) {
      stopCommercialMapOrbitMotion(camera, controls);
      controls.enabled = true;
      controls.enableDamping = true;
      controls.enablePan = interiorFrame?.enablePan ?? true;
      controls.enableRotate = interiorFrame?.enableRotate ?? true;
      controls.enableZoom = true;
      controls.zoomToCursor = interiorFrame?.zoomToCursor ?? !miranteSelected;
    }
    targetPosition.current.copy(camera.position);
    targetLookAt.current.copy(controls?.target ?? targetLookAt.current);
    preserveManualView.current = true;
    resizeRefitSuppressedUntil.current = Date.now()
      + COMMERCIAL_MAP_MANUAL_NAVIGATION_REFIT_SUPPRESSION_MS;
    setTransitionControlsLocked(false);
    setCameraNavigating(false);
    gl.domElement.style.cursor = 'grab';
    invalidate();
  }, [
    camera,
    cancelCameraTransition,
    cancelScheduledResizeRefit,
    gl,
    interiorFrame,
    invalidate,
    miranteSelected,
    setCameraNavigating,
    sceneChristmasCameraOwned,
    sceneSoyHarvestCameraOwned,
  ]);

  const cancelTransientNavigationRef = useRef(cancelTransientNavigation);
  cancelTransientNavigationRef.current = cancelTransientNavigation;
  const presenting = useCommercialMapPresentationVisible();
  useLayoutEffect(() => {
    if (!presenting) {
      resumeViewport.current = { width: window.innerWidth, height: window.innerHeight };
      cancelTransientNavigationRef.current();
      if (controlsRef.current) controlsRef.current.enabled = false;
      return;
    }
    const state = getScene();
    const rect = gl.domElement.parentElement?.getBoundingClientRect();
    if (rect?.width && rect.height && (state.size.width !== rect.width || state.size.height !== rect.height)) {
      state.setSize(rect.width, rect.height, rect.top, rect.left);
    }
    invalidate();
    if (!resumeViewport.current) return;
    // Visibility changes notify the mobile dock and ResizeObserver even if
    // the viewport stayed identical. Keep the presented lens until new input
    // or a real resize. Never block controls or explicit camera commands.
    const listeners = new AbortController();
    const release = () => { resumeViewport.current = null; listeners.abort(); };
    for (const event of ['pointerdown', 'keydown', 'wheel', 'resize']) {
      window.addEventListener(event, release, { capture: true, passive: true, signal: listeners.signal });
    }
    return () => listeners.abort();
  }, [presenting, getScene, gl, invalidate]);
  useEffect(() => {
    if (!inputEnabled) return;
    return registerCommercialMapNavigationCancellation({
      canvas: gl.domElement,
      controlsElement: controlsRef.current?.domElement ?? gl.domElement,
      // Keep the pointer registry through DPR/viewport and camera-limit updates.
      onCancel: () => cancelTransientNavigationRef.current(),
    });
  }, [gl, inputEnabled]);

  const captureLunarCamera = useCallback((): LunarCameraSnapshot | null => {
    const controls = controlsRef.current;
    if (!controls || !(camera instanceof THREE.PerspectiveCamera)) return null;
    return {
      position: camera.position.clone(),
      target: controls.target.clone(),
      quaternion: camera.quaternion.clone(),
      fov: camera.fov,
      near: camera.near,
      far: camera.far,
      zoom: camera.zoom,
      viewOffset: readContextualCameraViewOffset(camera),
      exposure: gl.toneMappingExposure,
      controls: {
        enabled: controls.enabled,
        enableDamping: controls.enableDamping,
        dampingFactor: controls.dampingFactor,
        enablePan: controls.enablePan,
        enableRotate: controls.enableRotate,
        enableZoom: controls.enableZoom,
        zoomToCursor: controls.zoomToCursor,
        autoRotate: controls.autoRotate,
      },
    };
  }, [camera, gl]);

  const lockLunarCamera = useCallback(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.enabled = false;
    controls.enableDamping = false;
    controls.enablePan = false;
    controls.enableRotate = false;
    controls.enableZoom = false;
    controls.autoRotate = false;
    navigation.current.active = false;
    navigation.current.navigating = false;
    gl.domElement.style.cursor = 'default';
    if (camera instanceof THREE.PerspectiveCamera) camera.clearViewOffset();
  }, [camera, gl]);

  const restoreLunarControlState = useCallback((snapshot: LunarCameraSnapshot) => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.enabled = snapshot.controls.enabled;
    controls.enableDamping = snapshot.controls.enableDamping;
    controls.dampingFactor = snapshot.controls.dampingFactor;
    controls.enablePan = snapshot.controls.enablePan;
    controls.enableRotate = snapshot.controls.enableRotate;
    controls.enableZoom = snapshot.controls.enableZoom;
    controls.zoomToCursor = snapshot.controls.zoomToCursor;
    controls.autoRotate = snapshot.controls.autoRotate;
    gl.domElement.style.cursor = snapshot.controls.enabled ? 'grab' : '';
  }, [gl]);

  const restoreLunarCamera = useCallback((snapshot: LunarCameraSnapshot) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const controls = controlsRef.current;
    const safeSnapshot = clampLunarSnapshot(snapshot);
    animating.current = false;
    camera.position.copy(safeSnapshot.position);
    camera.quaternion.copy(safeSnapshot.quaternion);
    camera.fov = safeSnapshot.fov;
    camera.near = safeSnapshot.near;
    camera.far = cameraFarPlane;
    camera.zoom = safeSnapshot.zoom;
    applyContextualCameraViewOffset(camera, size.width, size.height, safeSnapshot.viewOffset);
    if (controls) {
      controls.target.copy(safeSnapshot.target);
      restoreLunarControlState(safeSnapshot);
      controls.minDistance = controlsMinimumDistance;
      controls.maxDistance = controlsMaximumDistance;
      controls.update();
      // Preserve any deliberate camera roll even though OrbitControls normally has none.
      camera.quaternion.copy(safeSnapshot.quaternion);
    }
    setAppliedControlLimits({
      minDistance: controlsMinimumDistance,
      maxDistance: controlsMaximumDistance,
    });
    gl.toneMappingExposure = safeSnapshot.exposure;
    invalidate();
  }, [
    camera,
    cameraFarPlane,
    clampLunarSnapshot,
    controlsMaximumDistance,
    controlsMinimumDistance,
    gl,
    invalidate,
    restoreLunarControlState,
    size.width,
    size.height,
  ]);
  const restoreLunarCameraRef = useRef(restoreLunarCamera);
  useEffect(() => {
    restoreLunarCameraRef.current = restoreLunarCamera;
  }, [restoreLunarCamera]);

  const configureLunarPath = useCallback(() => {
    if (!lunarTreeEntity || !(camera instanceof THREE.PerspectiveCamera)) return false;
    const path = lunarPath.current;
    const scratch = lunarScratch.current;
    const bounds = strategicLandmarkBounds(lunarTreeEntity);
    const facing = strategicLandmarkFacingRadians(lunarTreeEntity);
    const offsetX = APOLLO_XIV_LAYOUT.replicaOffset[0];
    const offsetZ = APOLLO_XIV_LAYOUT.replicaOffset[1];
    const cosine = Math.cos(facing);
    const sine = Math.sin(facing);
    path.anchor.set(
      bounds.centerX + cosine * offsetX + sine * offsetZ,
      lunarTreeEntity.geometry.elevation,
      bounds.centerZ - sine * offsetX + cosine * offsetZ,
    );
    path.rocketHeight = apolloXivReplicaHeight(
      strategicLandmarkVisualHeight(lunarTreeEntity) ?? lunarTreeEntity.geometry.extrusionHeight,
    );
    path.mapTarget.set(
      extent.centerX,
      Math.min(1.6, extent.maxHeight * 0.1),
      extent.centerZ,
    );
    // Face the clearing. A rear approach would put the lunar tree between the
    // camera and the lettering, particularly on narrow portrait displays.
    path.outward.set(0.95, 0, 0.31).normalize();
    path.side.set(-path.outward.z, 0, path.outward.x).normalize();

    const mobile = Math.min(size.width, size.height) <= 720;
    const portrait = size.height > size.width * 1.04;
    path.exteriorDistance = path.rocketHeight * 2.08;
    path.exteriorSideOffset = -0.32;
    path.exteriorHeightRatio = 1.03;
    path.exteriorTargetHeightRatio = 0.51;
    path.chaseDistance = path.rocketHeight * -0.32;
    path.chaseSideOffset = path.rocketHeight * 1.32;
    path.exteriorFov = portrait ? 44 : 41;
    path.chaseFov = portrait ? 45 : mobile ? 42 : 39;
    path.finalFov = portrait ? 42 : mobile ? 40 : 38;

    writeLunarExteriorPose(path, 0, path.exteriorPosition, path.exteriorTarget);
    writeLunarChasePose(
      path,
      lunarLaunchAltitudeAt(
        LUNAR_LAUNCH_TIMELINE.completionStart,
        extent.diagonal,
        path.rocketHeight,
      ),
      path.completionPosition,
      path.completionTarget,
    );

    path.finalTarget.copy(path.mapTarget);
    scratch.fromPosition.set(
      portrait ? 0.06 : 0.22,
      portrait ? 0.93 : mobile ? 0.88 : 0.84,
      portrait ? 0.37 : 0.48,
    ).normalize();
    const finalDistance = fitDistanceForDirection(
      extent,
      path.finalFov,
      size.width / Math.max(size.height, 1),
      scratch.fromPosition,
      portrait ? 0.94 : mobile ? 0.98 : 1.04,
    );
    path.finalPosition.copy(path.finalTarget).addScaledVector(scratch.fromPosition, finalDistance);
    const clampedFinal = clampCommercialMapCameraPosition({
      position: path.finalPosition.toArray() as [number, number, number],
      target: path.finalTarget.toArray() as [number, number, number],
      minDistance: controlsMinimumDistance,
      maxDistance: controlsMaximumDistance,
    });
    path.finalPosition.set(...clampedFinal.position);
    return true;
  }, [
    camera,
    controlsMaximumDistance,
    controlsMinimumDistance,
    extent,
    lunarTreeEntity,
    size.height,
    size.width,
  ]);

  const scheduleResizeRefit = useCallback(() => {
    if (cinematicBlocksResizeRefit()) {
      pendingResizeRefit.current = false;
      cancelScheduledResizeRefit();
      return;
    }
    if (
      useSceneVisitStore.getState().enabled &&
      !parkStore.getState().interiorEntityId
    )
      return;
    if (
      lunarCameraLockedRef.current
      || shouldSuppressCommercialMapResizeRefit(Date.now(), resizeRefitSuppressedUntil.current)
    ) {
      pendingResizeRefit.current = false;
      cancelScheduledResizeRefit();
      return;
    }
    pendingResizeRefit.current = true;
    cancelScheduledResizeRefit();
    if (navigation.current.active) return;

    const runRefit = () => {
      resizeRefitTimer.current = null;
      if (cinematicBlocksResizeRefit()) { pendingResizeRefit.current = false; return; }
      if (navigation.current.active || lunarCameraLockedRef.current) return;
      if (shouldSuppressCommercialMapResizeRefit(Date.now(), resizeRefitSuppressedUntil.current)) {
        pendingResizeRefit.current = false;
        return;
      }

      const detailSheetDragging = gl.domElement
        .closest('.commercial-map-viewport')
        ?.classList.contains('is-detail-sheet-dragging') ?? false;
      if (detailSheetDragging) {
        resizeRefitTimer.current = window.setTimeout(
          runRefit,
          COMMERCIAL_MAP_RESIZE_REFIT_DEBOUNCE_MS,
        );
        return;
      }

      pendingResizeRefit.current = false;
      resizeRefitView.current();
    };

    resizeRefitTimer.current = window.setTimeout(
      runRefit,
      COMMERCIAL_MAP_RESIZE_REFIT_DEBOUNCE_MS,
    );
  }, [
    cancelScheduledResizeRefit,
    gl,
    cinematicBlocksResizeRefit,
    parkStore,
    useSceneVisitStore,
  ]);

  // Claim the next frame during commit, before panel effects can schedule work.
  // Camera coordinates still change only inside the single frame controller.
  useLayoutEffect(() => {
    const selectedId = selectedEntity?.id ?? null;
    const interiorId = interiorEntity?.id ?? null;
    if (soyEnabled || christmasActive || performance.now() - Math.max(soyRestoredAt.current, christmasRestoredAt.current) < 300
      || (visitEnabled && !interiorId) || performance.now() - visitRestoredAt.current < 300) {
      cancelScheduledResizeRefit();
      cameraTransition.current.active = false;
      animating.current = false;
      navigation.current.active = navigation.current.navigating = navigation.current.settling = false;
      previousSelection.current = selectedId; previousInterior.current = interiorId;
      previousPreset.current = preset; previousSequence.current = cameraSequence;
      previousSegment.current = activeSegment?.id ?? null;
      previousDetailsLayout.current = activePanel === 'details';
      previousParking.current = { active: parkingActive, sequence: parkingCameraSequence,
        blockId: selectedParkingBlockId, spaceId: selectedParkingSpaceId, view: parkingCameraView };
      targetPosition.current.copy(camera.position);
      targetLookAt.current.copy(controlsRef.current?.target ?? targetLookAt.current);
      preserveManualView.current = true;
      setTransitionControlsLocked(false); setCameraNavigating(false);
      return;
    }
    const interiorChanged = interiorId !== previousInterior.current;
    const exitingInterior = !interiorId && previousInterior.current !== null;
    const selectionChanged = selectedId !== previousSelection.current;
    const segmentId = activeSegment?.id ?? null;
    const segmentChanged = segmentId !== previousSegment.current;
    const presetChanged = preset !== previousPreset.current;
    const sequenceChanged = cameraSequence !== previousSequence.current;
    const detailsLayoutChanged = (activePanel === 'details') !== previousDetailsLayout.current;
    const parkingChanged = parkingActive && (
      !previousParking.current.active
      || previousParking.current.sequence !== parkingCameraSequence
      || previousParking.current.blockId !== selectedParkingBlockId
      || previousParking.current.spaceId !== selectedParkingSpaceId
      || previousParking.current.view !== parkingCameraView
    );
    const parkingClosed = previousParking.current.active && !parkingActive;
    const suppressDetailsRefit = detailsLayoutChanged && suppressNextDetailsRefit.current;

    if (lunarCameraLocked) {
      previousSelection.current = selectedId;
      previousPreset.current = preset;
      previousSequence.current = cameraSequence;
      previousSegment.current = segmentId;
      previousDetailsLayout.current = activePanel === 'details';
      return;
    }
    if (suppressDetailsRefit) suppressNextDetailsRefit.current = false;

    // A pending panel/resize fit must never restart or overwrite a newer click.
    // All explicit requests replace the single flight from its visible pose.
    if (interiorChanged || selectionChanged || segmentChanged || presetChanged || sequenceChanged) {
      cancelScheduledResizeRefit();
      pendingResizeRefit.current = false;
    }

    if (interiorEntity) {
      if (previousInterior.current === null) {
        cancelCameraTransition(true);
        const controls = controlsRef.current;
        if (controls && camera instanceof THREE.PerspectiveCamera) {
          parkStore.getState().setInteriorReturnView({
            position: camera.position.toArray() as [number, number, number],
            target: controls.target.toArray() as [number, number, number],
          });
          interiorReturnLens.current = { fov: camera.fov, near: camera.near, far: camera.far, zoom: camera.zoom, viewOffset: readContextualCameraViewOffset(camera) };
        }
      }
      if (interiorChanged) {
        cancelCameraTransition(true);
        interiorOverview.current = null;
      }
      const geometryChanged = interiorFrame?.pavilion
        ? interiorFrame.pavilion.key !== previousInteriorFrame.current?.pavilion?.key
        : interiorFrame !== previousInteriorFrame.current;
      const pose = restoreView.current;
      if (interiorFrame && pose?.position && pose.target) {
        targetPosition.current.set(...pose.position);
        targetLookAt.current.set(...pose.target);
        startCameraMove(interiorFrame.minDistance, interiorFrame.maxDistance, true,
          { fov: pose.fov, zoom: pose.zoom }, 'public-restore', true);
        restoreView.current = null;
        preserveManualView.current = true;
      } else if (interiorFrame && (interiorChanged || geometryChanged)) queueInterior();
      previousInterior.current = interiorId;
      previousInteriorFrame.current = interiorFrame;
      previousSelection.current = selectedId;
      previousPreset.current = preset;
      previousSequence.current = cameraSequence;
      previousSegment.current = segmentId;
      previousDetailsLayout.current = activePanel === 'details';
      initialized.current = true;
      return;
    }

    if (restoreView.current?.position && restoreView.current.target) {
      const pose = restoreView.current;
      targetPosition.current.set(...pose.position!);
      targetLookAt.current.set(...pose.target!);
      startCameraMove(controlsMinimumDistance, controlsMaximumDistance, true,
        { ...interiorReturnLens.current, fov: pose.fov ?? 38, zoom: pose.zoom ?? 1 }, 'public-restore', true);
      preserveManualView.current = true;
      resizeRefitSuppressedUntil.current = Date.now() + COMMERCIAL_MAP_MANUAL_NAVIGATION_REFIT_SUPPRESSION_MS;
      cancelScheduledResizeRefit();
      pendingResizeRefit.current = false;
      restoreView.current = null;
      initialized.current = true;
      if (exitingInterior) {
        parkStore.getState().setInteriorReturnView(null);
        interiorReturnLens.current = null;
      }
    } else if (exitingInterior) {
      const snapshot = parkStore.getState().interiorReturnView;
      if (snapshot) {
        targetPosition.current.set(...snapshot.position);
        targetLookAt.current.set(...snapshot.target);
        startCameraMove(controlsMinimumDistance, controlsMaximumDistance, true, interiorReturnLens.current ?? { fov: 38, far: cameraFarPlane, zoom: 1 }, 'interior-return', true);
        preserveManualView.current = true;
        parkStore.getState().setInteriorReturnView(null);
        interiorReturnLens.current = null;
      } else if (selectedEntity) queueSelection(selectedEntity);
      else if (framingSegment) queueSegment(framingSegment, framingSegmentEntities);
      else queuePreset(preset);
    } else if (!initialized.current) {
      if (parkingActive) queueParking();
      else if (returnView.current) {
        targetPosition.current.set(...returnView.current.position);
        targetLookAt.current.set(...returnView.current.target);
        startCameraMove(
          cameraDistanceBounds.minDistance,
          cameraDistanceBounds.maxDistance,
          true,
          { fov: 38, far: cameraFarPlane, zoom: 1 },
          'interior-return',
        );
        returnView.current = null;
        parkStore.getState().setInteriorReturnView(null);
      } else if (selectedEntity) queueSelection(selectedEntity);
      else if (framingSegment) queueSegment(framingSegment, framingSegmentEntities);
      else queuePreset(preset);
      initialized.current = true;
    } else if (parkingActive) {
      // Opening parking clears the ordinary selection in the same store update;
      // do not let selectionChanged cancel the newly requested parking frame.
      if (parkingChanged) {
        cancelScheduledResizeRefit();
        pendingResizeRefit.current = false;
        queueParking();
      }
    } else if (sequenceChanged && selectedEntity && gastronomyPointPosition(selectedEntity)) {
      // Dashboard location can clear the segment and focus a point in one update.
      queueSelection(selectedEntity);
    } else if (presetChanged) {
      if (framingSegment) queueSegment(framingSegment, framingSegmentEntities);
      else queuePreset(preset);
    } else if (segmentChanged) {
      if (framingSegment) queueSegment(framingSegment, framingSegmentEntities);
      else queuePreset(preset);
    } else if (sequenceChanged) {
      if (selectedEntity) queueSelection(selectedEntity);
      else if (framingSegment) queueSegment(framingSegment, framingSegmentEntities);
      else queuePreset(preset);
    } else if (selectionChanged && selectedEntity) {
      if (!publicPolicy) queueSelection(selectedEntity);
    } else if (parkingClosed) {
      cancelCameraTransition(true);
      preserveManualView.current = true;
      cancelScheduledResizeRefit();
      pendingResizeRefit.current = false;
      targetPosition.current.copy(camera.position);
      targetLookAt.current.copy(controlsRef.current?.target ?? targetLookAt.current);
      clampQueuedCameraPose(controlsMinimumDistance, controlsMaximumDistance);
      const needsSafetyTransition = camera.position.distanceTo(targetPosition.current) > 0.0001
        || (controlsRef.current?.target.distanceTo(targetLookAt.current) ?? 0) > 0.0001;
      setParkingControlLimits(null);
      if (needsSafetyTransition) {
        const currentDistance = camera.position.distanceTo(
          controlsRef.current?.target ?? targetLookAt.current,
        );
        setAppliedControlLimits({
          minDistance: Math.min(controlsMinimumDistance, currentDistance),
          maxDistance: Math.max(controlsMaximumDistance, currentDistance),
        });
        startCameraMove(controlsMinimumDistance, controlsMaximumDistance, true, {}, 'parking-return-limits');
        preserveManualView.current = true;
      } else {
        animating.current = false;
        setAppliedControlLimits({
          minDistance: controlsMinimumDistance,
          maxDistance: controlsMaximumDistance,
        });
      }
    } else if (
      (selectionChanged && !selectedEntity) ||
      (detailsLayoutChanged && parkStore.getState().selectionWithoutFocusId)
    ) {
      cancelCameraTransition(true);
      preserveManualView.current = true;
      cancelScheduledResizeRefit();
      pendingResizeRefit.current = false;
      animating.current = false;
    } else if (!publicPolicy && detailsLayoutChanged && selectedEntity && !suppressDetailsRefit) {
      queueSelection(selectedEntity);
    }

    previousSelection.current = selectedId;
    previousInterior.current = interiorId;
    previousInteriorFrame.current = null;
    previousPreset.current = preset;
    previousSequence.current = cameraSequence;
    previousSegment.current = segmentId;
    previousDetailsLayout.current = activePanel === 'details';
    previousParking.current = {
      active: parkingActive,
      sequence: parkingCameraSequence,
      blockId: selectedParkingBlockId,
      spaceId: selectedParkingSpaceId,
      view: parkingCameraView,
    };
  }, [
    activePanel,
    activeSegment,
    activeSegmentEntities,
    visitEnabled,
    visitRestoredAt,
    soyEnabled,
    christmasActive,
    soyRestoredAt,
    christmasRestoredAt,
    framingSegment,
    framingSegmentEntities,
    publicPolicy,
    camera,
    cameraDistanceBounds.maxDistance,
    cameraDistanceBounds.minDistance,
    cameraFarPlane,
    cameraSequence,
    cancelCameraTransition,
    cancelScheduledResizeRefit,
    clampQueuedCameraPose,
    controlsMaximumDistance,
    controlsMinimumDistance,
    interiorEntity,
    interiorFrame,
    invalidate,
    parkingActive,
    parkingCameraSequence,
    parkingCameraView,
    lunarCameraLocked,
    preset,
    queueParking,
    initialPublicView,
    queueInterior,
    queuePreset,
    queueSegment,
    queueSelection,
    selectedEntity,
    selectedParkingBlockId,
    selectedParkingSpaceId,
    startCameraMove,
    setCameraNavigating,
    parkStore,
  ]);

  useLayoutEffect(() => {
    if (saleFrameSequence === lastSaleFrame.current || publicPolicy || saleFrameEntityIds.size === 0) return;
    // Interior geometry arrives via the existing request after entering a pavilion.
    // Consume only when it is ready, after the normal scene-entry transition.
    if (interiorEntity) {
      if (!interiorFrame?.pavilion) return;
      const hasRequestedModule = interiorFrame.pavilion.modules.some(module => module.entityId && saleFrameEntityIds.has(module.entityId));
      if (!hasRequestedModule) return;
      interiorOverview.current = null;
      cancelScheduledResizeRefit();
      pendingResizeRefit.current = false;
      queueInterior();
    } else {
      const targets = exteriorRenderedEntities.filter(entity => saleFrameEntityIds.has(entity.id));
      if (!targets.length) return;
      cancelScheduledResizeRefit();
      pendingResizeRefit.current = false;
      queueSegment(PUBLIC_FOCUS_FRAMING, targets);
    }
    lastSaleFrame.current = saleFrameSequence;
  }, [cancelScheduledResizeRefit, exteriorRenderedEntities, interiorEntity, interiorFrame, publicPolicy, queueInterior, queueSegment, saleFrameEntityIds, saleFrameSequence]);

  useLayoutEffect(() => {
    if (!publicCompanyFocusEntities.length || !publicCompanyFocus
      || publicCompanyFocus.requestId === consumedPublicCompanyFocus.current) return;
    consumedPublicCompanyFocus.current = publicCompanyFocus.requestId;
    cancelScheduledResizeRefit();
    pendingResizeRefit.current = false;
    queueSegment(PUBLIC_FOCUS_FRAMING, publicCompanyFocusEntities);
  }, [cancelScheduledResizeRefit, publicCompanyFocus, publicCompanyFocusEntities, queueSegment]);

  useLayoutEffect(() => {
    if (!interiorFrame?.pavilion || !interiorCommand
      || interiorCommand.entityId !== interiorEntity?.id
      || interiorCommand.requestId <= consumedInteriorCommand.current) return;
    consumedInteriorCommand.current = interiorCommand.requestId;
    cancelScheduledResizeRefit();
    pendingResizeRefit.current = false;
    const frame = resolveInteriorView({
      frame: interiorFrame, action: interiorCommand.action, position: camera.position,
      target: controlsRef.current?.target ?? interiorFrame.target,
      selectedModuleId: parkStore.getState().selectedModuleId,
      width: size.width, height: size.height, insets: readContextualViewportInsets(gl.domElement),
    });
    if (!frame) return;
    targetPosition.current.copy(frame.position);
    targetLookAt.current.copy(frame.target);
    if (interiorCommand.action !== 'inspect') interiorOverview.current = interiorCommand.action;
    startCameraMove(interiorFrame.minDistance, interiorFrame.maxDistance, true, frame,
      `interior-view:${interiorFrame.entityId}:${interiorCommand.action}:${interiorCommand.requestId}`);
    preserveManualView.current = interiorCommand.action === 'inspect';
  }, [
    camera,
    cancelScheduledResizeRefit,
    gl,
    interiorCommand,
    interiorEntity?.id,
    interiorFrame,
    size.width,
    size.height,
    startCameraMove,
    parkStore,
  ]);

  useEffect(() => {
    const previous = previousViewportSize.current;
    const resizeThreshold = interiorFrame?.pavilion ? 24 : 2;
    const resized = Math.abs(previous.width - size.width) >= resizeThreshold
      || Math.abs(previous.height - size.height) >= resizeThreshold;

    if (!resized || !initialized.current) return undefined;
    previousViewportSize.current = { width: size.width, height: size.height };

    if (lunarCameraLocked) return undefined;

    scheduleResizeRefit();
    return undefined;
  }, [
    scheduleResizeRefit,
    interiorFrame?.pavilion,
    size.height,
    size.width,
    lunarCameraLocked,
  ]);

  useEffect(() => {
    // Sheet observers publish once per layout change; the existing debouncer
    // coalesces drag frames and retains manual pan/zoom ownership.
    const onPanelResize = () => {
      if (!presenting) return;
      if (!initialized.current || navigation.current.active) return;
      if (parkStore.getState().activePanel === "details-layers") return;
      // Restoring the same dock can notify after camera ownership is released.
      // Drop that notification before the debounce outlives the handoff guard;
      // it must not start a new panel flight over the restored snapshot.
      if (cinematicBlocksResizeRefit()) return;
      // Public sheets are an inspection overlay. Opening/closing them must not
      // issue a camera command; actual viewport resizing still fits.
      if (gl.domElement.closest('.public-map-shell')) return;
      if (preserveManualView.current) resizeRefitSuppressedUntil.current = 0;
      scheduleResizeRefit();
    };
    window.addEventListener('commercial-map-panel-resize', onPanelResize);
    return () => window.removeEventListener('commercial-map-panel-resize', onPanelResize);
  }, [
    gl,
    presenting,
    scheduleResizeRefit,
    cinematicBlocksResizeRefit,
    parkStore,
  ]);

  useLayoutEffect(() => {
    if (sceneSoyHarvestCameraOwned() || sceneChristmasCameraOwned()) return;
    if (camera instanceof THREE.PerspectiveCamera && camera.view?.enabled) {
      applyContextualCameraViewOffset(
        camera,
        size.width,
        size.height,
        readContextualCameraViewOffset(camera),
      );
    }
  }, [
    camera,
    size.width,
    size.height,
    sceneChristmasCameraOwned,
    sceneSoyHarvestCameraOwned,
  ]);

  const clampTarget = useCallback(() => {
    if (sceneSoyHarvestCameraOwned() || sceneChristmasCameraOwned()) return;
    const controls = controlsRef.current;
    if (!controls) return;
    clampCameraTarget(
      controls.target,
      camera.position,
      camera.position.distanceTo(controls.target),
      effectiveControlsMaximumDistance,
    );
  }, [
    camera,
    clampCameraTarget,
    effectiveControlsMaximumDistance,
    sceneChristmasCameraOwned,
    sceneSoyHarvestCameraOwned,
  ]);

  const handleControlsStart = useCallback(() => {
    if (
      lunarCameraLockedRef.current ||
      sceneSoyHarvestCameraOwned() ||
      sceneChristmasCameraOwned()
    )
      return;
    const controls = controlsRef.current;
    const alreadyNavigating = navigation.current.navigating
      || navigation.current.settling;
    const currentTarget = controls?.target ?? targetLookAt.current;
    const currentDistance = camera.position.distanceTo(currentTarget);
    cancelScheduledResizeRefit();
    animating.current = false;
    setAppliedControlLimits({
      minDistance: Math.min(effectiveControlsMinimumDistance, currentDistance),
      maxDistance: Math.max(effectiveControlsMaximumDistance, currentDistance),
    });
    navigation.current.active = true;
    navigation.current.navigating = alreadyNavigating;
    navigation.current.settling = false;
    navigation.current.stableFrames = 0;
    navigation.current.startPosition.copy(camera.position);
    navigation.current.startTarget.copy(controls?.target ?? targetLookAt.current);
  }, [
    camera,
    cancelScheduledResizeRefit,
    effectiveControlsMaximumDistance,
    effectiveControlsMinimumDistance,
    sceneChristmasCameraOwned,
    sceneSoyHarvestCameraOwned,
  ]);

  const handleControlsChange = useCallback(() => {
    if (
      lunarCameraLockedRef.current ||
      cameraTransition.current.active ||
      sceneSoyHarvestCameraOwned() ||
      sceneChristmasCameraOwned()
    )
      return;
    const controls = controlsRef.current;
    clampTarget();
    if (controls && navigation.current.active) {
      const cameraDelta = camera.position.distanceTo(navigation.current.startPosition);
      const targetDelta = controls.target.distanceTo(navigation.current.startTarget);
      if (isCameraNavigationMovement(cameraDelta, targetDelta)) {
        preserveManualView.current = true;
        resizeRefitSuppressedUntil.current = Date.now()
          + COMMERCIAL_MAP_MANUAL_NAVIGATION_REFIT_SUPPRESSION_MS;
        pendingResizeRefit.current = false;
        cancelScheduledResizeRefit();
        if (!navigation.current.navigating) {
          navigation.current.navigating = true;
          setCameraNavigating(true);
          gl.domElement.style.cursor = 'grabbing';
        }
      }
    }
    writeCameraDiagnostics();
    invalidate();
  }, [
    camera,
    cancelScheduledResizeRefit,
    clampTarget,
    gl,
    invalidate,
    setCameraNavigating,
    writeCameraDiagnostics,
    sceneChristmasCameraOwned,
    sceneSoyHarvestCameraOwned,
  ]);

  const handleControlsEnd = useCallback(() => {
    if (
      lunarCameraLockedRef.current ||
      sceneSoyHarvestCameraOwned() ||
      sceneChristmasCameraOwned()
    )
      return;
    const wasNavigating = navigation.current.navigating;
    navigation.current.active = false;
    if (wasNavigating) {
      navigation.current.settling = true;
      navigation.current.stableFrames = 0;
      navigation.current.lastPosition.copy(camera.position);
      navigation.current.lastTarget.copy(controlsRef.current?.target ?? targetLookAt.current);
      gl.domElement.style.cursor = 'grabbing';
    } else {
      navigation.current.navigating = false;
      navigation.current.settling = false;
      enforceDesiredCameraLimits();
    }
    if (pendingResizeRefit.current && !wasNavigating) scheduleResizeRefit();
    else pendingResizeRefit.current = false;
    invalidate();
  }, [
    camera,
    enforceDesiredCameraLimits,
    gl,
    invalidate,
    scheduleResizeRefit,
    sceneChristmasCameraOwned,
    sceneSoyHarvestCameraOwned,
  ]);

  useEffect(() => {
    if (
      lunarLaunchPhase === 'idle'
      || lunarLaunchSequence === lunarPath.current.sequence
    ) return;
    cancelCameraTransition(false);
    const snapshot = captureLunarCamera();
    if (!snapshot || !configureLunarPath()) {
      parkStore.getState().completeLunarLaunch(true);
      return;
    }

    const path = lunarPath.current;
    path.snapshot = snapshot;
    path.active = true;
    path.returning = false;
    path.sequence = lunarLaunchSequence;
    path.startedAt = lunarLaunchStartedAt
      ?? (typeof performance === 'undefined' ? Date.now() : performance.now());
    path.lastPhase = 'countdown';
    animating.current = false;
    pendingResizeRefit.current = false;
    cancelScheduledResizeRefit();
    resizeRefitSuppressedUntil.current = Date.now()
      + (LUNAR_LAUNCH_TIMELINE.end + 1) * 1000;
    lockLunarCamera();
    invalidate();
  }, [
    cancelCameraTransition,
    cancelScheduledResizeRefit,
    captureLunarCamera,
    configureLunarPath,
    invalidate,
    lockLunarCamera,
    lunarLaunchPhase,
    lunarLaunchSequence,
    lunarLaunchStartedAt,
    parkStore,
  ]);

  useEffect(() => {
    if (!lunarPath.current.active) return;
    configureLunarPath();
    invalidate();
  }, [configureLunarPath, invalidate, size.height, size.width]);

  useEffect(() => {
    const path = lunarPath.current;
    if (!lunarLaunchSkipRequested || !path.active || !path.snapshot) return;
    path.active = false;
    path.returning = false;
    suppressNextDetailsRefit.current = true;
    pendingResizeRefit.current = false;
    cancelScheduledResizeRefit();
    resizeRefitSuppressedUntil.current = 0;
    restoreLunarCamera(path.snapshot);
    parkStore.getState().completeLunarLaunch(true);
  }, [
    cancelScheduledResizeRefit,
    lunarLaunchSkipRequested,
    restoreLunarCamera,
    parkStore,
  ]);

  useEffect(() => {
    const path = lunarPath.current;
    if (
      lunarLaunchPhase !== 'idle'
      || (!path.active && !path.returning)
      || !path.snapshot
    ) return;
    path.active = false;
    path.returning = false;
    suppressNextDetailsRefit.current = true;
    pendingResizeRefit.current = false;
    cancelScheduledResizeRefit();
    resizeRefitSuppressedUntil.current = 0;
    restoreLunarCamera(path.snapshot);
    setCameraNavigating(false);
  }, [
    cancelScheduledResizeRefit,
    lunarLaunchPhase,
    restoreLunarCamera,
    setCameraNavigating,
  ]);

  useEffect(() => {
    const path = lunarPath.current;
    if (
      !lunarLaunchReturning
      || lunarLaunchReturnSequence === path.returnSequence
    ) return;
    // A return may be requested while an ordinary selection flight is running.
    // Release that controller's lock before the lunar timeline takes ownership.
    cancelCameraTransition(false);
    if (!path.snapshot || !(camera instanceof THREE.PerspectiveCamera)) {
      parkStore.getState().completeLunarLaunchReturn();
      return;
    }
    const controls = controlsRef.current;
    clampLunarSnapshot(path.snapshot);
    path.returnSequence = lunarLaunchReturnSequence;
    path.returning = true;
    path.active = false;
    path.returnStartedAt = typeof performance === 'undefined' ? Date.now() : performance.now();
    path.returnPosition.copy(camera.position);
    path.returnTarget.copy(controls?.target ?? targetLookAt.current);
    path.returnQuaternion.copy(camera.quaternion);
    path.returnFov = camera.fov;
    path.returnNear = camera.near;
    path.returnFar = camera.far;
    path.returnZoom = camera.zoom;
    path.returnExposure = gl.toneMappingExposure;
    animating.current = false;
    pendingResizeRefit.current = false;
    cancelScheduledResizeRefit();
    resizeRefitSuppressedUntil.current = Date.now()
      + (LUNAR_CAMERA_RETURN_DURATION + 0.8) * 1000;
    lockLunarCamera();
    invalidate();
  }, [
    camera,
    cancelCameraTransition,
    cancelScheduledResizeRefit,
    clampLunarSnapshot,
    gl,
    invalidate,
    lockLunarCamera,
    lunarLaunchReturnSequence,
    lunarLaunchReturning,
    parkStore,
  ]);

  useEffect(() => {
    const path = lunarPath.current;
    if (!path.returning || !path.snapshot || !(camera instanceof THREE.PerspectiveCamera)) {
      lunarReturnBoundsSignature.current = '';
      return;
    }
    const signature = [
      controlsMinimumDistance.toFixed(4),
      controlsMaximumDistance.toFixed(4),
      size.width.toFixed(2),
      size.height.toFixed(2),
    ].join(':');
    if (signature === lunarReturnBoundsSignature.current) return;
    lunarReturnBoundsSignature.current = signature;
    clampLunarSnapshot(path.snapshot);
    const controls = controlsRef.current;
    path.returnStartedAt = typeof performance === 'undefined' ? Date.now() : performance.now();
    path.returnPosition.copy(camera.position);
    path.returnTarget.copy(controls?.target ?? targetLookAt.current);
    path.returnQuaternion.copy(camera.quaternion);
    path.returnFov = camera.fov;
    path.returnNear = camera.near;
    path.returnFar = camera.far;
    path.returnZoom = camera.zoom;
    path.returnExposure = gl.toneMappingExposure;
    invalidate();
  }, [
    camera,
    clampLunarSnapshot,
    controlsMaximumDistance,
    controlsMinimumDistance,
    gl,
    invalidate,
    size.height,
    size.width,
  ]);

  useEffect(() => () => {
    cancelScheduledResizeRefit();
    pendingResizeRefit.current = false;
    resizeRefitSuppressedUntil.current = 0;
    const controls = controlsRef.current;
      const store = parkStore.getState();
    const path = lunarPath.current;
    if ((path.active || path.returning) && path.snapshot) {
      restoreLunarCameraRef.current(path.snapshot);
    }
    if (store.lunarLaunchPhase !== 'idle') store.completeLunarLaunch(true);
    else if (store.lunarLaunchReturning) store.completeLunarLaunchReturn();
    else if (store.lunarLaunchReturnAvailable) store.resetLunarLaunch();
    path.active = false;
    path.returning = false;
    cameraTransition.current.active = false;
    setCameraNavigating(false);
    gl.domElement.style.cursor = '';
    },
    [camera, cancelScheduledResizeRefit, gl, setCameraNavigating, parkStore],
  );

  useFrame(() => {
    if (christmasLease.apply()) { writeCameraDiagnostics(); return; }
    if (soyLease.apply()) { writeCameraDiagnostics(); return; }
    if (visitLease.apply(Boolean(interiorEntity))) { writeCameraDiagnostics(); return; }
    const path = lunarPath.current;
    const snapshot = path.snapshot;
    const perspective = camera instanceof THREE.PerspectiveCamera ? camera : null;
    const controls = controlsRef.current;
    const now = typeof performance === 'undefined' ? Date.now() : performance.now();

    if (path.returning && snapshot && perspective) {
      const progress = smootherstep(rangeProgress(
        (now - path.returnStartedAt) / 1000,
        0,
        LUNAR_CAMERA_RETURN_DURATION,
      ));
      const scratch = lunarScratch.current;
      scratch.position.lerpVectors(path.returnPosition, snapshot.position, progress);
      scratch.target.lerpVectors(path.returnTarget, snapshot.target, progress);
      scratch.quaternion.slerpQuaternions(path.returnQuaternion, snapshot.quaternion, progress);
      perspective.position.copy(scratch.position);
      perspective.quaternion.copy(scratch.quaternion);
      perspective.fov = THREE.MathUtils.lerp(path.returnFov, snapshot.fov, progress);
      perspective.near = THREE.MathUtils.lerp(path.returnNear, snapshot.near, progress);
      perspective.far = THREE.MathUtils.lerp(path.returnFar, snapshot.far, progress);
      perspective.zoom = THREE.MathUtils.lerp(path.returnZoom, snapshot.zoom, progress);
      perspective.updateProjectionMatrix();
      controls?.target.copy(scratch.target);
      gl.toneMappingExposure = THREE.MathUtils.lerp(
        path.returnExposure,
        snapshot.exposure,
        progress,
      );

      if (progress >= 0.99999) {
        path.returning = false;
        suppressNextDetailsRefit.current = true;
        restoreLunarCamera(snapshot);
        parkStore.getState().completeLunarLaunchReturn();
      } else invalidate();
      return;
    }

    if (path.active && snapshot && perspective) {
      // Read the store synchronously as well as through the React subscription.
      // A skip requested during the 260 ms cleanup window must win over the
      // natural completion frame even if React has not committed the effect yet.
      const liveLaunchState = parkStore.getState();
      if (liveLaunchState.lunarLaunchSkipRequested) {
        path.active = false;
        path.returning = false;
        suppressNextDetailsRefit.current = true;
        pendingResizeRefit.current = false;
        cancelScheduledResizeRefit();
        resizeRefitSuppressedUntil.current = 0;
        restoreLunarCamera(snapshot);
        liveLaunchState.completeLunarLaunch(true);
        return;
      }
      try {
        const elapsed = Math.max(0, (lunarLaunchFrameTime() - path.startedAt) / 1000);
        const sample = sampleLunarLaunchMotion(
          elapsed,
          extent.diagonal,
          path.rocketHeight,
          lunarScratch.current.motion,
        );
        const phase = sample.phase;
        const scratch = lunarScratch.current;
        let nextFov = path.exteriorFov;
        let nextZoom = 1;

        if (phase !== 'idle' && phase !== path.lastPhase) {
          path.lastPhase = phase;
          parkStore.getState().setLunarLaunchPhase(phase, path.sequence);
        }

        if (elapsed < LUNAR_CAMERA_INITIAL_SETTLE_END) {
          const progress = smootherstep(rangeProgress(
            elapsed,
            0,
            LUNAR_CAMERA_INITIAL_SETTLE_END,
          ));
          writeLunarExteriorPose(path, 0, path.exteriorPosition, path.exteriorTarget, 0);
          scratch.position.lerpVectors(snapshot.position, path.exteriorPosition, progress);
          scratch.target.lerpVectors(snapshot.target, path.exteriorTarget, progress);
          setLunarLookQuaternion(
            scratch.toQuaternion,
            scratch.matrix,
            path.exteriorPosition,
            path.exteriorTarget,
            scratch.up,
          );
          scratch.quaternion.slerpQuaternions(
            snapshot.quaternion,
            scratch.toQuaternion,
            progress,
          );
          nextFov = THREE.MathUtils.lerp(snapshot.fov, path.exteriorFov, progress);
          nextZoom = THREE.MathUtils.lerp(snapshot.zoom, 1, progress);
        } else if (elapsed < LUNAR_LAUNCH_TIMELINE.cameraTransitionStart) {
          const approach = smootherstep(rangeProgress(elapsed, LUNAR_CAMERA_INITIAL_SETTLE_END, LUNAR_LAUNCH_TIMELINE.liftoffStart));
          writeLunarExteriorPose(path, sample.altitude, scratch.position, scratch.target, approach);
          setLunarLookQuaternion(
            scratch.quaternion,
            scratch.matrix,
            scratch.position,
            scratch.target,
            scratch.up,
          );
        } else if (elapsed < LUNAR_LAUNCH_TIMELINE.cinematicAscentStart) {
          const progress = smootherstep(rangeProgress(
            elapsed,
            LUNAR_LAUNCH_TIMELINE.cameraTransitionStart,
            LUNAR_LAUNCH_TIMELINE.cinematicAscentStart,
          ));
          writeLunarExteriorPose(path, sample.altitude, scratch.fromPosition, scratch.fromTarget);
          writeLunarChasePose(path, sample.altitude, scratch.position, scratch.target);
          // Preserve the orbit radius. Linear interpolation alone cuts across
          // the arc and pushes the nose behind the countdown on the turn.
          const radius = THREE.MathUtils.lerp(
            scratch.fromPosition.distanceTo(scratch.fromTarget),
            scratch.position.distanceTo(scratch.target),
            progress,
          );
          scratch.position.lerpVectors(scratch.fromPosition, scratch.position, progress);
          scratch.target.lerpVectors(scratch.fromTarget, scratch.target, progress);
          scratch.position.sub(scratch.target).setLength(radius).add(scratch.target);
          setLunarLookQuaternion(
            scratch.quaternion,
            scratch.matrix,
            scratch.position,
            scratch.target,
            scratch.up,
          );
          nextFov = THREE.MathUtils.lerp(path.exteriorFov, path.chaseFov, progress);
        } else if (elapsed < LUNAR_LAUNCH_TIMELINE.completionStart) {
          writeLunarChasePose(path, sample.altitude, scratch.position, scratch.target);
          setLunarLookQuaternion(
            scratch.quaternion,
            scratch.matrix,
            scratch.position,
            scratch.target,
            scratch.up,
          );
          nextFov = path.chaseFov;
        } else {
          const progress = smootherstep(rangeProgress(
            elapsed,
            LUNAR_LAUNCH_TIMELINE.completionStart,
            LUNAR_LAUNCH_TIMELINE.cleanupStart,
          ));
          scratch.position.lerpVectors(path.completionPosition, path.finalPosition, progress);
          scratch.target.lerpVectors(path.completionTarget, path.finalTarget, progress);
          setLunarLookQuaternion(
            scratch.fromQuaternion,
            scratch.matrix,
            path.completionPosition,
            path.completionTarget,
            scratch.up,
          );
          setLunarLookQuaternion(
            scratch.toQuaternion,
            scratch.matrix,
            path.finalPosition,
            path.finalTarget,
            scratch.up,
          );
          scratch.quaternion.slerpQuaternions(
            scratch.fromQuaternion,
            scratch.toQuaternion,
            progress,
          );
          nextFov = THREE.MathUtils.lerp(path.chaseFov, path.finalFov, progress);
        }

        const shake = sample.vibration * path.rocketHeight * 0.0032;
        const lateralShake = Math.sin(elapsed * 47.3) * shake;
        const verticalShake = Math.sin(elapsed * 39.1 + 0.72) * shake * 0.55;
        scratch.position.addScaledVector(path.side, lateralShake);
        scratch.position.y += verticalShake;
        scratch.target.addScaledVector(path.side, lateralShake);
        scratch.target.y += verticalShake;
        const cinematicDistance = scratch.position.distanceTo(scratch.target);
        if (cinematicDistance > controlsMaximumDistance) {
          scratch.position.sub(scratch.target)
            .setLength(controlsMaximumDistance)
            .add(scratch.target);
        }

        perspective.position.copy(scratch.position);
        perspective.quaternion.copy(scratch.quaternion);
        perspective.fov = nextFov;
        perspective.near = Math.min(snapshot.near, 0.04);
        perspective.far = Math.max(cameraFarPlane, 900, extent.diagonal * 12);
        perspective.zoom = nextZoom;
        perspective.updateProjectionMatrix();
        controls?.target.copy(scratch.target);
        targetPosition.current.copy(scratch.position);
        targetLookAt.current.copy(scratch.target);
        const revealProgress = smootherstep(rangeProgress(
          elapsed,
          LUNAR_LAUNCH_TIMELINE.completionStart,
          LUNAR_LAUNCH_TIMELINE.cleanupStart,
        ));
        gl.toneMappingExposure = snapshot.exposure * (
          1
          + sample.groundLight * 0.055
          - sample.ascentProgress * (1 - revealProgress) * 0.018
        );

        if (elapsed >= LUNAR_LAUNCH_TIMELINE.end) {
          path.active = false;
          path.lastPhase = 'idle';
          perspective.position.copy(path.finalPosition);
          controls?.target.copy(path.finalTarget);
          setLunarLookQuaternion(
            perspective.quaternion,
            scratch.matrix,
            path.finalPosition,
            path.finalTarget,
            scratch.up,
          );
          perspective.fov = path.finalFov;
          perspective.updateProjectionMatrix();
          gl.toneMappingExposure = snapshot.exposure;
          restoreLunarControlState(snapshot);
          if (controls) {
            controls.minDistance = controlsMinimumDistance;
            controls.maxDistance = controlsMaximumDistance;
          }
          controls?.update();
          setAppliedControlLimits({
            minDistance: controlsMinimumDistance,
            maxDistance: controlsMaximumDistance,
          });
          animating.current = false;
          lunarCameraLockedRef.current = false;
          parkStore.getState().completeLunarLaunch(false);
        } else invalidate();
      } catch (error) {
        path.active = false;
        suppressNextDetailsRefit.current = true;
        restoreLunarCamera(snapshot);
        parkStore.getState().completeLunarLaunch(true);
        if (commercialMapDiagnosticsEnabled) console.error('[CommercialMap] lunar camera cleanup after runtime failure', error);
      }
      return;
    }

    if (lunarCameraLockedRef.current) return;
    if (animating.current) {
      const transition = cameraTransition.current;
      if (transition.active && perspective) {
        const progress = transition.durationMs === 0 ? 1 : resolveCameraTransitionProgress(
          now - transition.startedAt,
          transition.durationMs,
        );
        if (transition.source.startsWith(`interior-view:${interiorEntity?.id}:`) || transition.source === `interior-sale:${interiorEntity?.id}`) {
          interpolateInteriorOrbit(transition.fromPosition, transition.fromTarget,
            transition.toPosition, transition.toTarget, progress, perspective.position,
            controls?.target ?? targetLookAt.current, interiorOrbitScratch.current);
          perspective.lookAt(controls?.target ?? targetLookAt.current);
        } else {
          perspective.position.lerpVectors(
            transition.fromPosition,
            transition.toPosition,
            progress,
          );
          perspective.quaternion.slerpQuaternions(
            transition.fromQuaternion,
            transition.toQuaternion,
            progress,
          );
          stabilizeCameraTransitionUp(
            perspective.quaternion,
            perspective.up,
            transitionScratch.current.direction,
            transitionScratch.current.matrix,
          );
          controls?.target.lerpVectors(
            transition.fromTarget,
            transition.toTarget,
            progress,
          );
        }
        perspective.fov = THREE.MathUtils.lerp(
          transition.fromLens.fov,
          transition.toLens.fov,
          progress,
        );
        perspective.near = THREE.MathUtils.lerp(
          transition.fromLens.near,
          transition.toLens.near,
          progress,
        );
        perspective.far = THREE.MathUtils.lerp(
          transition.fromLens.far,
          transition.toLens.far,
          progress,
        );
        perspective.zoom = THREE.MathUtils.lerp(
          transition.fromLens.zoom,
          transition.toLens.zoom,
          progress,
        );
        applyContextualCameraViewOffset(perspective, size.width, size.height, {
          x: THREE.MathUtils.lerp(transition.fromLens.viewOffset?.x ?? 0, transition.toLens.viewOffset?.x ?? 0, progress),
          y: THREE.MathUtils.lerp(transition.fromLens.viewOffset?.y ?? 0, transition.toLens.viewOffset?.y ?? 0, progress),
        });

        if (progress >= 0.99999) {
          transition.active = false;
          animating.current = false;
          perspective.position.copy(transition.toPosition);
          perspective.quaternion.copy(transition.toQuaternion);
          perspective.fov = transition.toLens.fov;
          perspective.near = transition.toLens.near;
          perspective.far = transition.toLens.far;
          perspective.zoom = transition.toLens.zoom;
          applyContextualCameraViewOffset(perspective, size.width, size.height, transition.toLens.viewOffset);
          controls?.target.copy(transition.toTarget);
          perspective.quaternion.copy(transition.toQuaternion);
          if (controls) {
            controls.enabled = true;
            controls.enableDamping = true;
            controls.enablePan = interiorFrame?.enablePan ?? true;
            controls.enableRotate = interiorFrame?.enableRotate ?? true;
            controls.enableZoom = true;
            controls.zoomToCursor = interiorFrame?.zoomToCursor ?? !miranteSelected;
          }
          setTransitionControlsLocked(false);
          setCameraNavigating(false);
          gl.domElement.style.cursor = 'grab';
          gl.domElement.dataset.commercialMapCameraTransition = JSON.stringify({
            status: 'completed',
            source: transition.source,
            sequence: transition.sequence,
            startedAt: Number(transition.startedAt.toFixed(2)),
            durationMs: Number(transition.durationMs.toFixed(2)),
            completedAt: Number(now.toFixed(2)),
            elapsedMs: Number((now - transition.startedAt).toFixed(2)),
          });
          const completedDistance = perspective.position.distanceTo(transition.toTarget);
          setAppliedControlLimits({
            minDistance: preserveManualView.current ? Math.min(effectiveControlsMinimumDistance, completedDistance) : effectiveControlsMinimumDistance,
            maxDistance: preserveManualView.current ? Math.max(effectiveControlsMaximumDistance, completedDistance) : effectiveControlsMaximumDistance,
          });
          setAppliedAngles(desiredAngles);
          writeCameraDiagnostics(true);
          // Demand rendering needs a final frame after controls synchronize
          // matrixWorld so HTML access markers settle at the completed pose.
          invalidate();
        } else {
          writeCameraDiagnostics();
          invalidate();
        }
      }
    }
    if (!animating.current && camera instanceof THREE.PerspectiveCamera) {
      const range = camera.position.distanceTo(controlsRef.current?.target ?? targetLookAt.current);
      const near = interiorFrame?.near ?? resolveCommercialMapCameraNearPlane(range, camera.position.y);
      const far = interiorFrame?.far ?? cameraFarPlane;
      if (Math.abs(camera.near - near) > 0.00001 || camera.far !== far) {
        camera.near = near;
        camera.far = far;
        camera.updateProjectionMatrix();
        invalidate();
      }
    }
    if (navigation.current.settling && controls) {
      const cameraDelta = camera.position.distanceTo(navigation.current.lastPosition);
      const targetDelta = controls.target.distanceTo(navigation.current.lastTarget);
      navigation.current.lastPosition.copy(camera.position);
      navigation.current.lastTarget.copy(controls.target);
      if (cameraDelta < 0.00008 && targetDelta < 0.00008) {
        navigation.current.stableFrames += 1;
      } else {
        navigation.current.stableFrames = 0;
      }
      if (navigation.current.stableFrames >= 3) {
        navigation.current.settling = false;
        navigation.current.navigating = false;
        setCameraNavigating(false);
        gl.domElement.style.cursor = 'grab';
        enforceDesiredCameraLimits();
        writeCameraDiagnostics(true);
      } else {
        invalidate();
      }
    }
  // Controls update at -1; project DOM labels only after this camera pose.
  }, -0.5);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={inputEnabled && presenting && !soyEnabled && !(visitEnabled && !interiorEntity) && !lunarCameraLocked && !transitionControlsLocked && !christmasActive}
      enableDamping={!soyEnabled && !lunarCameraLocked && !transitionControlsLocked && !christmasActive}
      dampingFactor={interiorFrame?.dampingFactor ?? (interiorEntity ? 0.11 : 0.14)}
      enablePan={!lunarCameraLocked && !transitionControlsLocked && (interiorFrame?.enablePan ?? true)}
      enableRotate={!lunarCameraLocked && !transitionControlsLocked && (interiorFrame?.enableRotate ?? true)}
      enableZoom={!lunarCameraLocked && !transitionControlsLocked}
      minDistance={appliedControlLimits.minDistance}
      maxDistance={appliedControlLimits.maxDistance}
      minPolarAngle={appliedAngles.minPolarAngle}
      maxPolarAngle={appliedAngles.maxPolarAngle}
      screenSpacePanning={Boolean(interiorEntity)}
      panSpeed={1.05}
      zoomSpeed={1.12}
      zoomToCursor={(interiorFrame?.zoomToCursor ?? !miranteSelected) && !lunarCameraLocked && !transitionControlsLocked}
      mouseButtons={interiorFrame?.mouseButtons ?? {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      }}
      touches={interiorFrame?.touches ?? {
        ONE: THREE.TOUCH.PAN,
        TWO: interiorFrame?.enableRotate === false
          ? THREE.TOUCH.DOLLY_PAN
          : THREE.TOUCH.DOLLY_ROTATE,
      }}
      minAzimuthAngle={appliedAngles.minAzimuthAngle}
      maxAzimuthAngle={appliedAngles.maxAzimuthAngle}
      onStart={handleControlsStart}
      onEnd={handleControlsEnd}
      onChange={handleControlsChange}
    />
  );
}

/** Camera motion is intentionally isolated from Scene. Subscribing the scene
 * root made every gesture reconcile all entity meshes merely to suppress hover.
 */
function NavigationInteractionCoordinator({
  onHover,
  onCursor,
}: {
  onHover: (entityId: string | null) => void;
  onCursor: (cursor: 'grab' | 'grabbing' | 'pointer') => void;
}) {
  const cameraNavigating = useCommercialMapStore((state) => state.cameraNavigating);
  useEffect(() => {
    if (!cameraNavigating) return;
    onHover(null);
    onCursor('grabbing');
  }, [cameraNavigating, onCursor, onHover]);
  return null;
}

type HydrologyCatalog = typeof import('../../utils/sceneHydrology');
let hydrologyCatalog: HydrologyCatalog | undefined;
const emptyHydrology = { nodes: [], segments: [] };

function useSceneHydrology(enabled: boolean, entities: MapEntity[], active: boolean) {
  const [catalog, setCatalog] = useState(hydrologyCatalog);
  useEffect(() => {
    if (!enabled || catalog) return;
    let current = true;
    const load = () => {
      void import('../../utils/sceneHydrology').then(module => {
        hydrologyCatalog = module;
        if (current) setCatalog(module);
      }).catch(() => { /* Retry on reconnection or the next activation. */ });
    };
    load();
    window.addEventListener('online', load);
    return () => { current = false; window.removeEventListener('online', load); };
  }, [enabled, catalog, active]);
  return useMemo(() => enabled && catalog ? catalog.selectSceneHydrology(entities) : emptyHydrology, [enabled, catalog, entities]);
}

function NightAwareEnvironment(props: ComponentProps<typeof CommercialMapEnvironment>) {
  const night = useCommercialMapStore((state) => state.nightModeActive);
  return <CommercialMapEnvironment {...props} nightMode={!props.staticDaylight && (night || props.nightMode)} />;
}

function NightAwareResidentialDistrict(props: ComponentProps<typeof LateralResidentialDistrict>) {
  const night = useCommercialMapStore((state) => state.nightModeActive);
  return <LateralResidentialDistrict {...props} nightMode={night || props.nightMode} />;
}

function NightAwareRestaurantFrontage(props: ComponentProps<typeof RestaurantFrontageLayer>) {
  const globalNight = useCommercialMapStore((state) => state.nightModeActive);
  return <RestaurantFrontageLayer {...props} night={globalNight || props.night} />;
}

function useExteriorMarkerPresentation(night: boolean, qualityTier: CommercialMapQualityTier) {
  const presentationVisible = useCommercialMapPresentationVisible();
  const globalNight = useCommercialMapStore((state) => state.nightModeActive);
  const reducedGraphics = useCommercialMapStore((state) => state.reducedGraphics);
  const [motionAllowed, setMotionAllowed] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setMotionAllowed(!preference.matches && document.visibilityState === 'visible');
    update();
    preference.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      preference.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  return {
    night: globalNight || night,
    motionEnabled: presentationVisible && motionAllowed,
    reducedGraphics: reducedGraphics || qualityTier === 'LOW',
    limitedAnimation: qualityTier === 'MEDIUM',
  };
}

type ExteriorMarkerQuality = { qualityTier: CommercialMapQualityTier };
type ExteriorMarkerProps<T extends { motionEnabled: boolean; reducedGraphics: boolean; limitedAnimation?: boolean }> =
  Omit<T, 'motionEnabled' | 'reducedGraphics' | 'limitedAnimation'> & ExteriorMarkerQuality;

function ExteriorGastronomyMarkers({ night, qualityTier, ...props }: ExteriorMarkerProps<ComponentProps<typeof GastronomyStructureMarkers>>) {
  return <GastronomyStructureMarkers {...props} {...useExteriorMarkerPresentation(night, qualityTier)} />;
}

function ExteriorPavilionMarkers({ night, qualityTier, ...props }: ExteriorMarkerProps<ComponentProps<typeof PavilionSalesProgressMarkers>>) {
  return <PavilionSalesProgressMarkers {...props} {...useExteriorMarkerPresentation(night, qualityTier)} />;
}

const EMPTY_PUBLIC_SALES: ReadonlySet<string> = new Set();
const EMPTY_GROUPED_PUBLIC_ENTITIES: ReadonlySet<string> = new Set();

// Inventory refreshes can change lots without changing the ordered objects
// that build the ground, roads and vegetation. Preserve their mesh inputs.
function useStableMembers<T>(members: T[]): T[] {
  const last = useRef(members);
  if (last.current.length !== members.length
    || (last.current !== members && members.some((member, i) => last.current[i] !== member))) {
    last.current = members;
  }
  return last.current;
}

export const CommercialParkScene = memo(function Scene({
  active = true,
  fixedOverview = false,
  timelineViewReader,
  replay,
  entities,
  parkingOwnerEntities = entities,
  siteEnvironmentEntities = entities,
  lots,
  calibration,
  matchingEntityIds,
  filtersActive: snapshotFiltersActive,
  sceneSegmentId,
  sceneInteriorEntityId,
  parkInterior,
  isolatedArea,
  segmentOverride,
  interactiveEntityIds = null,
  enterablePavilionIds,
  publicFocusEntityIds = null,
  publicCompanyGroups,
  publicLotNumberInventory,
  publicCompanyFocus,
  initialPublicView,
  publicParkOverlay,
  parkObjects,
  parkGrid,
  technicalValidationAllowed = false,
  renderQualityTier = 'HIGH',
  christmasEnabled = false,
}: CommercialMapSceneProps) {
  const useSceneVisitStore = useParkExtension(useVisitStore);
  const useSceneSalesStore = useParkExtension(useSalesStore);
  const useSceneSoyHarvestStore = useParkExtension(useSoyHarvestStore);
  const useSceneChristmasSession = useParkExtension(useChristmasSession);
  const sceneSoyHarvestCameraOwned = useParkCameraLease(
    isSoyHarvestCameraOwned,
  );
  const sceneChristmasCameraOwned = useParkCameraLease(isChristmasCameraOwned);
  const parkStore = useParkStore();
  const isolatedPark = useIsolatedPark();
  // Suspend before constructing siblings. Suspending only inside B12 makes
  // React replay terrain/road/material preparation while its worker finishes.
  const publicPolicy = usePublicScenePolicy();
  const naturalPark = publicPolicy?.mode === 'public-park';
  const visitEnabled = useSceneVisitStore((state) => state.enabled);
  const publicPavilion = Boolean(interactiveEntityIds && sceneInteriorEntityId && !parkInterior);
  if (!publicPolicy && entities.some((entity) => resolveStrategicLandmarkKind(entity) === 'fenasoja-headquarters')) {
    readPreparedHeadquartersGeometry();
  }
  const bootStarted = useRef(false);
  if (!bootStarted.current) {
    bootStarted.current = true;
    markCommercialMapStage('critical-scene:start');
  }
  const selectedRecordId = useCommercialMapStore((state) => state.selectedEntityId);
  const interiorEntityId = useCommercialMapStore((state) => state.interiorEntityId);
  const hoveredEntityId = useCommercialMapStore((state) => state.hoveredEntityId);
  const setSelectedEntityId = useCommercialMapStore((state) => state.setSelectedEntityId);
  const setHoveredEntityId = useCommercialMapStore((state) => state.setHoveredEntityId);
  const focusSelection = useCommercialMapStore((state) => state.focusSelection);
  const enterInterior = useCommercialMapStore((state) => state.enterInterior);
  const switchInterior = useCommercialMapStore((state) => state.switchInterior);
  const labelsVisible = useCommercialMapStore((state) => state.labelsVisible);
  const treesVisible = useCommercialMapStore((state) => state.treesVisible);
  const hydrologicalModeActive = useCommercialMapStore((state) => state.hydrologicalModeActive);
  const setSelectedHydrologicalElementId = useCommercialMapStore(
    (state) => state.setSelectedHydrologicalElementId,
  );
  const layerVisibility = useCommercialMapStore((state) => state.layerVisibility);
  const layerOpacity = useCommercialMapStore((state) => state.layerOpacity);
  const pavilion5ExteriorLift = useMemo(() => publicPolicy?.mode === 'public-external' || hydrologicalModeActive
    ? 0 : exporuralPavilion5ExteriorLift(entities.filter(entity => layerVisibility[entity.layerId] !== false)),
  [entities, hydrologicalModeActive, layerVisibility, publicPolicy]);
  const parkingInspectionOpen = useCommercialMapStore((state) => state.parkingInspectionOpen);
  const parkingPresentation = useMemo(
    () => rearParkingLayerPresentation(parkingOwnerEntities, layerVisibility, layerOpacity),
    [layerOpacity, layerVisibility, parkingOwnerEntities],
  );
  const rearParkingAvailable = rearParkingVisibleInArea(isolatedArea) && parkingPresentation.visible;
  const rearParkingEnabled = rearParkingAvailable && !hydrologicalModeActive;
  // Legacy presentation props are canonical; hardware controls execution only.
  const reducedGraphics = COMMERCIAL_MAP_CANONICAL_CONTENT.reducedGraphics;
  // Preset visual de Vendas: oculta apenas ambientação decorativa.
  const salesPresentationActive = useCommercialMapStore((state) => state.salesPresentationActive);
  const selectionWithoutFocusId = useCommercialMapStore((state) => state.selectionWithoutFocusId);
  const salesModeActive =
    useSceneSalesStore((state) => state.salesModeActive) &&
    !interactiveEntityIds;
  const selectionWithoutFocus = selectionWithoutFocusId !== null && selectionWithoutFocusId === selectedRecordId;
  const salesSelectedLotIds = useSalesSelectedLotIds();
  const lunarLaunchPhase = useCommercialMapStore((state) => state.lunarLaunchPhase);
  const lunarLaunchReturning = useCommercialMapStore((state) => state.lunarLaunchReturning);
  const lunarCinematicActive = lunarLaunchPhase !== 'idle' || lunarLaunchReturning;
  const sunriseRunning = useCommercialMapStore((state) => state.sunrisePhase === 'running');
  const soyCinematicActive = useSceneSoyHarvestStore(
    (state) => state.enabled || state.status === "restoring",
  );
  const christmasActive = useSceneChristmasSession(
    (state) => state.phase === "preparing" || state.phase === "flying",
  );
  const technicalValidationVisible = useCommercialMapStore((state) => state.technicalValidationVisible);
  const fallbackSegmentId = useCommercialMapStore((state) => sceneSegmentId === undefined ? state.activeSegmentId : null);
  const activeSegmentId = sceneSegmentId === undefined ? fallbackSegmentId : sceneSegmentId;
  // Never apply an exterior/previous interior filter to newly opened modules.
  const filtersActive = snapshotFiltersActive
    && (sceneInteriorEntityId === undefined || sceneInteriorEntityId === interiorEntityId);
  const [interiorCameraRequest, setInteriorCameraRequest] = useState<InteriorCameraRequest | null>(null);
  const exteriorGroup = useRef<THREE.Group>(null);
  const sceneObject = useThree((state) => state.scene);
  const raycaster = useThree((state) => state.raycaster);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const setCanvasCursor = useCallback((cursor: 'grab' | 'grabbing' | 'pointer') => {
    gl.domElement.style.cursor = cursor;
  }, [gl]);
  const sceneElectricalInfrastructure = useMemo(
    () => selectCommercialElectricalInfrastructureForScene(entities),
    [entities],
  );
  // Keep the camera extent tied to the base park as operational overlays change.
  const electricalModels = parkGrid ?? sceneElectricalInfrastructure;
  const electricalSceneLayout = useMemo(
    () =>
      parkGrid?.layout ??
      buildElectricalSceneLayout(
        sceneElectricalInfrastructure.nodes,
        sceneElectricalInfrastructure.connections,
        entities,
        !isolatedArea,
      ),
    [sceneElectricalInfrastructure, entities, isolatedArea, parkGrid],
  );
  const extras = useMapFeatures();
  const sceneHydrologicalInfrastructure = useSceneHydrology(extras.hydrology_enabled, entities, hydrologicalModeActive);
  const extent = useMemo(
    () => getSceneExtent(
      entities,
      [
        ...(parkAccessVisibleInArea(isolatedArea) ? PARK_ACCESS_SCENE_SUPPORT_POINTS : []),
        ...(rearParkingVisibleInArea(isolatedArea) ? REAR_PARKING_SCENE_SUPPORT_POINTS : []),
        ...(!isolatedArea && !hydrologicalModeActive ? REAR_ROAD_SCENE_SUPPORT_POINTS : []),
        ...(hydrologicalModeActive
          ? [...sceneElectricalInfrastructure.nodes, ...sceneHydrologicalInfrastructure.nodes]
          : sceneElectricalInfrastructure.nodes),
      ],
    ),
    [
      entities,
      hydrologicalModeActive,
      isolatedArea,
      sceneElectricalInfrastructure.nodes,
      sceneHydrologicalInfrastructure.nodes,
    ],
  );
  // Camera presets may frame a mode-specific subset, but the environment owns
  // one stable world envelope. This keeps its ground textures, geometry and
  // shader inputs alive instead of rebuilding them on every mode toggle.
  const environmentExtent = useMemo(
    () => getSceneExtent(
      entities,
      [
        ...(parkAccessVisibleInArea(isolatedArea) ? PARK_ACCESS_SCENE_SUPPORT_POINTS : []),
        ...(rearParkingVisibleInArea(isolatedArea) ? REAR_PARKING_SCENE_SUPPORT_POINTS : []),
        ...(!isolatedArea ? REAR_ROAD_SCENE_SUPPORT_POINTS : []),
        ...sceneElectricalInfrastructure.nodes,
        ...sceneHydrologicalInfrastructure.nodes,
      ],
    ),
    [
      entities,
      isolatedArea,
      sceneElectricalInfrastructure.nodes,
      sceneHydrologicalInfrastructure.nodes,
    ],
  );
  // Shadow-only reach: the official park plus its own parking/access aprons.
  // Regional highway support points stay out so the 2048² shadow map is spent
  // on pavilions, trees and canopies instead of kilometres of highway verge.
  const shadowExtent = useMemo(
    () => getSceneExtent(
      entities,
      [
        ...(parkAccessVisibleInArea(isolatedArea) ? PARK_ACCESS_SCENE_SUPPORT_POINTS : []),
        ...(rearParkingVisibleInArea(isolatedArea) ? REAR_PARKING_SCENE_SUPPORT_POINTS : []),
      ],
    ),
    [entities, isolatedArea],
  );
  const sceneCenter = useMemo(() => [extent.centerX, extent.centerZ] as const, [extent.centerX, extent.centerZ]);
  const presentedMatchingEntityIds = useMemo(
    () => hydrologicalModeActive ? new Set<string>() : matchingEntityIds,
    [hydrologicalModeActive, matchingEntityIds],
  );
  const entityFiltersActive = filtersActive || hydrologicalModeActive;
  const rearRoadPresentation = useMemo(
    () => rearRoadLayerPresentation(
      entities,
      layerVisibility,
      layerOpacity,
      entityFiltersActive,
    ),
    [entities, entityFiltersActive, layerOpacity, layerVisibility],
  );
  const resolveUbiretamaPresentation = useMemo(createUbiretamaRoadPresentationResolver, []);
  const ubiretamaPresentation = useMemo(() => !isolatedArea
    ? resolveUbiretamaPresentation(entities) : null, [entities, isolatedArea, resolveUbiretamaPresentation]);
  const gateNineAccessPresentation = useMemo(() => buildGateNineAccessPresentation(entities), [entities]);
  const visitorGateProfiles = useMemo(() => new Map(entities.filter(e => isVisitorGrilleGate(e.publicIdentifier))
    .map(e => [e.publicIdentifier, visitorGateProfile(e.publicIdentifier, Boolean(gateNineAccessPresentation), entities)!])),
    [entities, gateNineAccessPresentation]);
  const resolveExporuralSouthRoad = useMemo(createExporuralSouthRoadPresentationResolver, []);
  const exporuralSouthRoadPresentation = useMemo(() => resolveExporuralSouthRoad(entities), [entities, resolveExporuralSouthRoad]);
  const rearRoadDebugVisible = useMemo(() => import.meta.env.DEV
    && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).has('rearRoadDebug'), []);
  const quadrasABDebugVisible = useMemo(() => import.meta.env.DEV
    && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).has('quadrasABDebug'), []);
  const activeSiteEnvironmentOwnerIdentifiers = useMemo(() => (
    isolatedArea
      ? new Set(entities.map((entity) => entity.publicIdentifier))
      : null
  ), [entities, isolatedArea]);
  const gastronomyStructures = useMemo(() => foodPointsByStructure(entities, lots), [entities, lots]);
  const gastronomyStructureIds = useMemo(() => new Set(gastronomyStructures.keys()), [gastronomyStructures]);
  const lotByEntity = useMemo(() => new Map(lots.map((lot) => [lot.entityId, lot])), [lots]);
  const packageByAnchor = useMemo(() => packagePrincipalsByAnchor(lots), [lots]);
  const positionedGastronomyEntities = useMemo(() => {
    const byId = new Map(entities.map(entity => [entity.id, entity]));
    const positioned = new Map<string, MapEntity>();
    for (const [id, points] of gastronomyStructures) {
      const structure = byId.get(id);
      for (const { entity } of points) {
        const position = resolveGastronomyMarkerAnchor(entity, structure, pavilion5ExteriorLift);
        if (position) positioned.set(entity.id, isGastronomyRoofPoint(entity)
          ? { ...entity, metadata: { ...entity.metadata, gastronomyMarkerPosition: position } } : entity);
      }
    }
    return positioned;
  }, [entities, gastronomyStructures, pavilion5ExteriorLift]);
  // Consulta pública: o entorno é apenas contexto cartográfico. A verificação
  // acontece aqui, no único ponto por onde passam clique, toque e hover.
  const canInspectEntity = useCallback(
    (entityId: string | null) => !interactiveEntityIds
      || (Boolean(entityId) && interactiveEntityIds.has(entityId as string)),
    [interactiveEntityIds],
  );
  const openPackageSaleDetails = useCallback((entityId: string) => {
      if (
        interactiveEntityIds ||
        !useSceneSalesStore.getState().salesModeActive
      )
        return false;
    const lot = lotByEntity.get(entityId);
    const included = lot?.commercialPackageRole === 'COMPONENT';
    const principal = packageByAnchor.get(entityId)
      ?? (lot?.commercialPackageRole === 'PRINCIPAL' ? lot : null)
      ?? (included ? lots.find((candidate) => candidate.id === lot.commercialPackagePrincipalLotId
        && candidate.commercialPackageRole === 'PRINCIPAL' && !candidate.archivedAt) : null);
    if (!principal) return false;
    if (included) toast.info(STALLONNE_INCLUDED_LABEL);
    setSelectedEntityId(principal.entityId, { focus: false });
    return true;
    },
    [
      interactiveEntityIds,
      lotByEntity,
      lots,
      packageByAnchor,
      setSelectedEntityId,
      useSceneSalesStore,
    ],
  );
  const handleEntitySelect = useCallback(
    (entityId: string) => {
      if (sceneSoyHarvestCameraOwned() || sceneChristmasCameraOwned()) return;
      if (useSceneVisitStore.getState().enabled) return;
    if (hydrologicalModeActive) return;
    if (!canInspectEntity(entityId)) return;
    if (lotByEntity.get(entityId)?.status === 'CEDED') {
      setSelectedEntityId(entityId, { focus: false });
      return;
    }
    if (openPackageSaleDetails(entityId)) return;
    // Em modo Vendas o clique pertence ao carrinho: não seleciona a entidade
    // nem abre o painel de detalhes padrão.
      if (
        !gastronomyStructureIds.has(entityId) &&
        !interactiveEntityIds &&
        !isolatedPark &&
        dispatchSalesLotClick(
          lotByEntity.get(entityId),
          null,
          entities.find((entity) => entity.id === entityId),
        )
      )
        return;
      setSelectedEntityId(entityId);
    },
    [
      canInspectEntity,
      entities,
      gastronomyStructureIds,
      hydrologicalModeActive,
      interactiveEntityIds,
      lotByEntity,
      openPackageSaleDetails,
      setSelectedEntityId,
      isolatedPark,
      sceneChristmasCameraOwned,
      sceneSoyHarvestCameraOwned,
      useSceneVisitStore,
    ],
  );
  const handleGastronomyPointSelect = useCallback(
    (entityId: string) => {
      if (
        sceneSoyHarvestCameraOwned() ||
        sceneChristmasCameraOwned() ||
        useSceneVisitStore.getState().enabled ||
        hydrologicalModeActive ||
        !canInspectEntity(entityId)
      )
        return;
      if (openPackageSaleDetails(entityId)) return;
      // The food point sheet owns the explicit choice of what goes into a sale.
      if (parkStore.getState().selectedEntityId !== entityId)
        setSelectedEntityId(entityId);
    },
    [
      canInspectEntity,
      hydrologicalModeActive,
      openPackageSaleDetails,
      setSelectedEntityId,
      parkStore,
      sceneChristmasCameraOwned,
      sceneSoyHarvestCameraOwned,
      useSceneVisitStore,
    ],
  );
  const handleEntityHover = useCallback(
    (entityId: string | null) => {
      if (sceneSoyHarvestCameraOwned() || sceneChristmasCameraOwned()) return;
      if (useSceneVisitStore.getState().enabled) return;
    if (hydrologicalModeActive) return;
    const allowed = canInspectEntity(entityId);
    setHoveredEntityId(allowed ? entityId : null);
    // A camada já pediu o cursor de ação antes de avisar o hover; no escopo
    // público o entorno volta imediatamente ao cursor de navegação.
    if (interactiveEntityIds && entityId && !allowed) {
        setCanvasCursor(
          parkStore.getState().cameraNavigating ? "grabbing" : "grab",
        );
      }
    },
    [
      canInspectEntity,
      hydrologicalModeActive,
      interactiveEntityIds,
      setCanvasCursor,
      setHoveredEntityId,
      parkStore,
      sceneChristmasCameraOwned,
      sceneSoyHarvestCameraOwned,
      useSceneVisitStore,
    ],
  );
  // Consulta pública: nenhuma entrada em interior de pavilhão pelo cenário.
  const handleEnterInterior = useCallback(
    (entityId: string) => {
      if (sceneChristmasCameraOwned() || useSceneVisitStore.getState().enabled)
        return;
      if (interactiveEntityIds && !interactiveEntityIds.has(entityId)) return;
      if (enterablePavilionIds && !enterablePavilionIds.has(entityId)) return;
      enterInterior(entityId);
    },
    [
      enterInterior,
      interactiveEntityIds,
      enterablePavilionIds,
      sceneChristmasCameraOwned,
      useSceneVisitStore,
    ],
  );
  const handleEntityFocus = useCallback(() => {
    if (useSceneVisitStore.getState().enabled) return;
    const { selectedEntityId, selectionWithoutFocusId } = parkStore.getState();
    if (selectionWithoutFocusId && selectionWithoutFocusId === selectedEntityId)
      return;
    if (!hydrologicalModeActive) focusSelection();
  }, [focusSelection, hydrologicalModeActive, parkStore, useSceneVisitStore]);
  const handlePavilionInteriorNavigate = useCallback(
    (targetEntityId: string) => {
      const currentInterior = parkStore.getState().interiorEntityId;
    if (!currentInterior || targetEntityId === currentInterior) return;
    const targetEntity = entities.find((candidate) => (
      candidate.id === targetEntityId
      && resolveStrategicLandmarkKind(candidate) === 'commercial-pavilion'
    ));
    // Navigation is immediate. The persistent controller replaces its current
    // flight from the current pose; no covering layer or timer owns this path.
    if (targetEntity) switchInterior(targetEntityId);
    },
    [entities, switchInterior, parkStore],
  );
  const handleHydrologicalSelect = useCallback((
    element: CommercialHydrologicalNode | CommercialHydrologicalPipeSegment,
  ) => {
    setSelectedHydrologicalElementId(element.id);
  }, [setSelectedHydrologicalElementId]);
  const resolvedSegmentByEntity = useMemo(
    () => buildCommercialMapSegmentIndex(entities, lots),
    [entities, lots],
  );
  const segmentByEntity = useMemo(() => {
    if ([...resolvedSegmentByEntity.values()].every((segment) => segment.behavior.visibleByDefault)) {
      return resolvedSegmentByEntity;
    }
    return new Map(
      [...resolvedSegmentByEntity].filter(([, segment]) => (
        segment.behavior.visibleByDefault || segment.id === activeSegmentId
      )),
    );
  }, [activeSegmentId, resolvedSegmentByEntity]);
  const selectedRecord = entities.find((entity) => entity.id === selectedRecordId);
  const selectionAnchorId = selectedRecordId ? lotByEntity.get(selectedRecordId)?.commercialPackageAnchorEntityId : null;
  const selectionAnchor = selectionAnchorId && selectionAnchorId !== selectedRecordId
    ? entities.find((entity) => entity.id === selectionAnchorId) : null;
  const positionedFoodPoint = selectedRecordId ? positionedGastronomyEntities.get(selectedRecordId) ?? null : null;
  // A point with its own emblem does not select the landmark it belongs to.
  const selectedEntity = positionedFoodPoint ? null : (selectedRecord?.classification === 'FOOD_POINT'
    ? entities.find((entity) => entity.id === selectedRecord.parentEntityId && gastronomyStructureIds.has(entity.id))
    : selectionAnchor ?? selectedRecord) ?? null;
  const selectedEntityId = selectedEntity?.id ?? null;
  const lunarTreeEntity = useMemo(
    () => entities.find((entity) => resolveStrategicLandmarkKind(entity) === 'lunar-tree') ?? null,
    [entities],
  );
  const interiorEntity = (parkInterior?.entities ?? entities).find((entity) => (
    entity.id === interiorEntityId && strategicLandmarkSupportsInterior(entity)
  )) ?? null;
  const visibleLayerEntities = useMemo(() => entities.filter((entity) => (
    layerVisibility[entity.layerId] !== false
  )), [entities, layerVisibility]);
  const selectedHiddenEntity = selectedEntity && layerVisibility[selectedEntity.layerId] === false ? selectedEntity : null;
  const renderedEntities = useMemo(() => selectedHiddenEntity
    ? [...visibleLayerEntities, selectedHiddenEntity]
    : visibleLayerEntities, [selectedHiddenEntity, visibleLayerEntities]);
  const commercialPavilionIdentity = useMemo(() => {
    const pavilionEntities = entities.filter((entity) => (
      resolveStrategicLandmarkKind(entity) === 'commercial-pavilion'
    ));
    return {
      ids: new Set(pavilionEntities.map((entity) => entity.id)),
      publicIdentifiers: new Set(pavilionEntities.map((entity) => (
        entity.publicIdentifier.trim().toLocaleUpperCase('pt-BR')
      ))),
    };
  }, [entities]);
  const exteriorRenderedEntities = useStableMembers(useMemo(() => renderedEntities.filter((entity) => {
    if (entity.classification === 'FOOD_POINT') return false;
    const packageLot = lotByEntity.get(entity.id);
    if (packageLot?.commercialPackageRole === 'PRINCIPAL' && packageLot.commercialPackageAnchorEntityId
      && packageLot.commercialPackageAnchorEntityId !== entity.id) return false;
    if (entity.classification !== 'INTERNAL_STAND') return true;
    if (entity.parentEntityId && commercialPavilionIdentity.ids.has(entity.parentEntityId)) {
      return false;
    }
    const metadataPavilion = typeof entity.metadata.pavilionPublicIdentifier === 'string'
      ? entity.metadata.pavilionPublicIdentifier.trim().toLocaleUpperCase('pt-BR')
      : null;
    if (metadataPavilion && commercialPavilionIdentity.publicIdentifiers.has(metadataPavilion)) {
      return false;
    }
    const publicIdentifier = entity.publicIdentifier.trim().toLocaleUpperCase('pt-BR');
    return ![...commercialPavilionIdentity.publicIdentifiers].some((pavilionIdentifier) => (
      new RegExp(`^${pavilionIdentifier}-M\\d{3}$`).test(publicIdentifier)
    ));
  }), [commercialPavilionIdentity, lotByEntity, renderedEntities]));
  const selectedPavilionModuleState = useMemo(() => {
    const pavilion = entities.find((entity) => entity.id === selectedEntityId);
    if (!pavilion || resolveStrategicLandmarkKind(pavilion) !== 'commercial-pavilion') {
      return new Map<string, CommercialPavilionModuleVisualState>();
    }
    return buildCommercialPavilionModuleVisualStateIndex(pavilion, entities, lots);
  }, [entities, lots, selectedEntityId]);
  const lotEntries = useMemo(() => exteriorRenderedEntities
    .map((entity) => ({ entity, lot: lotByEntity.get(entity.id) }))
    .filter((entry): entry is LotEntry => Boolean(entry.lot) && !packageByAnchor.has(entry.entity.id)),
  [exteriorRenderedEntities, lotByEntity, packageByAnchor]);
  const publicCompanyLayerActive = Boolean(publicPolicy && publicCompanyGroups?.length && !interiorEntity && !hydrologicalModeActive && !lunarCinematicActive);
  const publicLotNumbersActive = Boolean(publicPolicy && publicLotNumberInventory && !interiorEntity && !hydrologicalModeActive && !lunarCinematicActive);
  const publicLabelLayout = useMemo(() => publicLotNumbersActive ? new PublicMapLabelLayout() : undefined, [publicLotNumbersActive]);
  const publicLabelsActive = publicCompanyLayerActive || publicLotNumbersActive;
  const publicDisplayedLotEntities = useMemo(() => publicLabelsActive && publicPolicy && interactiveEntityIds
    ? exteriorRenderedEntities.filter(entity => interactiveEntityIds.has(entity.id)
      && publicPolicy.interactiveEntityIds.has(entity.id)
      && layerVisibility[entity.layerId] !== false
      && (layerOpacity[entity.layerId] ?? 1) > 0.015)
    : [], [exteriorRenderedEntities, interactiveEntityIds, layerOpacity, layerVisibility, publicLabelsActive, publicPolicy]);
  const publicCompanyGeometry = useMemo(() => publicCompanyLayerActive && publicCompanyGroups?.length && publicDisplayedLotEntities.length
    ? measureCommercialMapSync('public-company-geometry', () => preparePublicSoldCompanyGeometry(publicCompanyGroups, publicDisplayedLotEntities, true))
    : [], [publicCompanyLayerActive, publicCompanyGroups, publicDisplayedLotEntities, publicPolicy?.mode]);
  const groupedPublicEntityIds = useMemo(() => publicCompanyGeometry.length
    ? new Set(publicCompanyGeometry.flatMap(group => group.entityIds))
    : EMPTY_GROUPED_PUBLIC_ENTITIES, [publicCompanyGeometry]);
  const publicCompanyFocusCommand = useMemo(() => {
    if (!publicCompanyFocus) return null;
    const entityIds = publicCompanyFocus.entityIds.filter(id => groupedPublicEntityIds.has(id));
    return entityIds.length ? { ...publicCompanyFocus, entityIds } : null;
  }, [groupedPublicEntityIds, publicCompanyFocus]);
  const nonLotEntities = useStableMembers(useMemo(() => exteriorRenderedEntities.filter((entity) => (
    !lotByEntity.has(entity.id) || packageByAnchor.has(entity.id)
  )), [exteriorRenderedEntities, lotByEntity, packageByAnchor]));
  const lotLockObstacles = useMemo(() => nonLotEntities
    .filter(entity => ['PAVILION', 'BUILDING', 'RESTAURANT', 'RESTROOM', 'CHEMICAL_RESTROOM', 'ADMINISTRATION', 'SECURITY', 'EMERGENCY', 'SERVICE'].includes(entity.classification))
    .map(entity => entity.geometry.coordinates[0]), [nonLotEntities]);
  const circulationEntities = useMemo(() => (
    [...withExporuralSouthRoadPresentation(withGateFourDistrictPresentationEntities(nonLotEntities), exporuralSouthRoadPresentation),
      ...(gateNineAccessPresentation && nonLotEntities.some(entity => entity.id === gateNineAccessPresentation.ownerEntityId)
        ? [gateNineAccessPresentation.roadEntity] : []),
    ].filter((entity) => (
      (entity.classification === 'ROAD' || entity.classification === 'PEDESTRIAN_PATH')
      // Rua Brasília is intentionally retained here: its persisted surface is
      // the only canonical pavement from Quadra E through D1/D2/D3 to Q-R-02.
      // The rear-road layer complements it beyond this internal axis.
      && (isolatedArea || hydrologicalModeActive
        || !REPLACED_OFFICIAL_ROAD_IDENTIFIERS.includes(entity.publicIdentifier))
    ))
  ), [exporuralSouthRoadPresentation, gateNineAccessPresentation, hydrologicalModeActive, isolatedArea, nonLotEntities]);
  // Hover/selection rerenders must not rebuild the shared text atlas and fit.
  const territorialLabelEntities = useMemo(() => interactiveEntityIds
    ? exteriorRenderedEntities.filter(entity => interactiveEntityIds.has(entity.id)) : exteriorRenderedEntities,
  [exteriorRenderedEntities, interactiveEntityIds]);
  const territorialLabelRoads = useMemo(() => interactiveEntityIds
    ? circulationEntities.filter(entity => interactiveEntityIds.has(entity.id)) : circulationEntities,
  [circulationEntities, interactiveEntityIds]);
  const structuralEntities = useMemo(() => nonLotEntities.filter((entity) => (
    entity.classification !== 'ROAD' && entity.classification !== 'PEDESTRIAN_PATH'
  )).map((entity) => rearParkingEnabled ? rearParkingEntityForPresentation(entity) : entity), [nonLotEntities, rearParkingEnabled]);
  const gastronomyFocused = activeSegmentId === COMMERCIAL_MAP_SEGMENT_IDS.gastronomy
    || segmentOverride?.id === COMMERCIAL_MAP_SEGMENT_IDS.gastronomy;
  const gastronomyMarkerAnchors = useMemo(() => {
    const anchors: GastronomyMarkerAnchor[] = [];
    const byId = new Map([...structuralEntities, ...circulationEntities].map(entity => [entity.id, entity]));
    const isVisible = (entity: MapEntity) => canInspectEntity(entity.id)
      && layerVisibility[entity.layerId] !== false && (layerOpacity[entity.layerId] ?? 1) > 0.015
      && (!entityFiltersActive || presentedMatchingEntityIds.has(entity.id));
    for (const [id, points] of gastronomyStructures) {
      const structure = byId.get(id);
      if (!structure || !isVisible(structure)) continue;
      const selectableStructure = salesModeActive && packageByAnchor.has(structure.id);
      let needsStructureMarker = selectableStructure;
      for (const { entity } of points) {
        const positioned = positionedGastronomyEntities.get(entity.id);
        const position = positioned && gastronomyPointPosition(positioned);
        if (!position) needsStructureMarker = true;
        else if (isVisible(entity)) anchors.push({ id: entity.id, position, point: true });
      }
      if (needsStructureMarker) {
        const position = resolveGastronomyMarkerAnchor(structure, undefined, pavilion5ExteriorLift);
        if (position) anchors.push({ id: structure.id, position, selectable: selectableStructure });
      }
    }
    return anchors;
  }, [canInspectEntity, circulationEntities, entityFiltersActive, gastronomyStructures, layerOpacity,
    layerVisibility, packageByAnchor, pavilion5ExteriorLift, positionedGastronomyEntities, presentedMatchingEntityIds, salesModeActive, structuralEntities]);
  const cameraFramingEntities = useMemo(() => [
    ...exteriorRenderedEntities,
    ...[...positionedGastronomyEntities.values()].filter(entity => layerVisibility[entity.layerId] !== false),
  ], [exteriorRenderedEntities, layerVisibility, positionedGastronomyEntities]);
  const showGastronomyMarkers =
    !parkObjects &&
    !replay &&
    !publicPolicy &&
    !interiorEntity &&
    !visitEnabled &&
    !hydrologicalModeActive &&
    !lunarCinematicActive &&
    !soyCinematicActive &&
    !christmasActive &&
    !sunriseRunning &&
    !parkingInspectionOpen &&
    (!activeSegmentId ||
      activeSegmentId === COMMERCIAL_MAP_SEGMENT_IDS.gastronomy) &&
    (!segmentOverride ||
      segmentOverride.id === COMMERCIAL_MAP_SEGMENT_IDS.gastronomy) &&
    gastronomyMarkerAnchors.length > 0;
  const selectedGastronomyAnchor = showGastronomyMarkers
    ? gastronomyMarkerAnchors.find(({ id }) => id === selectedEntityId)
        ?.position
    : undefined;
  // A physical, read-only projection does not provide sales figures. An empty
  // business projection must never be presented as "0% vendido".
  const allowPavilionMarkers =
    !parkObjects &&
    !replay &&
    !publicPolicy &&
    !publicPavilion &&
    !interiorEntity &&
    !visitEnabled &&
    !hydrologicalModeActive &&
    !lunarCinematicActive &&
    !soyCinematicActive &&
    !christmasActive &&
    !parkingInspectionOpen &&
    !isolatedArea &&
    !segmentOverride &&
    (!activeSegmentId || activeSegmentId === "industria-comercio-servicos");
  const pavilionMarkerAnchors = useMemo(() => {
    if (!allowPavilionMarkers) return [];
    const progress = countPavilionSalesProgress(entities, lots);
    return structuralEntities.flatMap((entity) => {
      const counts = progress.get(entity.id);
      if (!counts || !canInspectEntity(entity.id) || layerVisibility[entity.layerId] === false
        || (layerOpacity[entity.layerId] ?? 1) <= 0.015
        || (entityFiltersActive && !presentedMatchingEntityIds.has(entity.id))) return [];
      const anchor = pavilionSalesProgressAnchor(entity, counts, entity.publicIdentifier === 'B8' ? pavilion5ExteriorLift : 0);
      return anchor ? [anchor] : [];
    });
  }, [allowPavilionMarkers, canInspectEntity, entities, entityFiltersActive, layerOpacity, layerVisibility, lots,
    pavilion5ExteriorLift, presentedMatchingEntityIds, structuralEntities]);
  // These seams and returns have no raycast. Their owners must already be in
  // the authorized scene. The enclosing PublicContextGroup keeps them passive.
  const pavilionComplexEntities = structuralEntities;
  const brigadaWing = useMemo(() => {
    const wing = pavilionComplexEntities.find(entity => entity.publicIdentifier === 'B19');
    return wing ? createBrigadaMilitaryWingLayout(wing,
      pavilionComplexEntities.find(entity => entity.publicIdentifier === 'B6')) : null;
  }, [pavilionComplexEntities]);
  const pavilionArchitectureVisible = !interiorEntity && !hydrologicalModeActive;
  const brigadaWingPresentationAvailable = Boolean(brigadaWing && !hydrologicalModeActive);
  const brigadaWingOpacity = brigadaWing ? Math.min(...brigadaWing.entityIds.map(id => {
    const owner = pavilionComplexEntities.find(entity => entity.id === id)!;
    return layerOpacity[owner.layerId] ?? 1;
  })) : 0;
  const exporuralRestroomEntityId = useMemo(() => entities.find(isExporuralSteakhouseRestroomAnnex)?.id, [entities]);
  const exporuralSteakhousePresentationAvailable = useMemo(() => {
    const steakhouse = structuralEntities.find((entity) => (
      resolveStrategicLandmarkKind(entity) === 'exporural-restaurant'
    ));
    return isExporuralSteakhousePresentationAvailable({
      presentInRenderedEntities: Boolean(steakhouse),
      selected: Boolean(steakhouse && selectedEntityId === steakhouse.id),
      layerOpacity: steakhouse ? layerOpacity[steakhouse.layerId] ?? 1 : 0,
    });
  }, [layerOpacity, selectedEntityId, structuralEntities]);
  const sceneTrees = useStableMembers(useMemo(
    () => publicPolicy?.mode === 'public-external' || publicPavilion ? [] : selectCommercialTreesForScene(entities, lots),
    [entities, lots, publicPolicy, publicPavilion],
  ));
  const rearRoadCompatibleSceneTrees = useMemo(() => {
    if (publicPolicy?.mode === 'public-external' || publicPavilion) return [];
    const baseTrees = (!isolatedArea
      || isolatedArea === COMMERCIAL_MAP_SEGMENT_IDS.industry)
      ? selectParkAccessCompatibleTreesForPresentation(sceneTrees)
      : sceneTrees;
    // Hydrology hides vegetation; it does not change its physical placement.
    const parkAccessCompatibleTrees = rearParkingAvailable
      ? [...baseTrees, ...reconcileRearParkingTrees(baseTrees, entities)]
      : baseTrees;
    const rearRoadCompatibleTrees = !isolatedArea
      ? selectRearRoadCompatibleTreesForPresentation(parkAccessCompatibleTrees, ubiretamaPresentation)
      : parkAccessCompatibleTrees;
    return rearRoadCompatibleTrees.filter(tree => arenaVegetationAllowed(tree.position, tree.canopyRadius));
  }, [entities, isolatedArea, publicPolicy, publicPavilion, rearParkingAvailable, sceneTrees, ubiretamaPresentation]);
  // Stable inventory: selecting a landmark or hiding vegetation must not move labels/checks.
  const territorialTreesRef = useRef(rearRoadCompatibleSceneTrees);
  if (territorialTreesRef.current.length !== rearRoadCompatibleSceneTrees.length || rearRoadCompatibleSceneTrees.some((tree, i) => {
    const previous = territorialTreesRef.current[i];
    return !previous || tree.position[0] !== previous.position[0] || tree.position[1] !== previous.position[1] || tree.canopyRadius !== previous.canopyRadius;
  })) territorialTreesRef.current = rearRoadCompatibleSceneTrees;
  const territorialTrees = territorialTreesRef.current;
  const territorialVegetationObstacles = useMemo(() => territorialTreeObstacles(territorialTrees), [territorialTrees]);
  const externalMarkerObstacles = useMemo(() => publicPolicy ? lotLockObstacles
    : [...lotLockObstacles, ...territorialVegetationObstacles.map(polygon => polygon[0])],
  [lotLockObstacles, publicPolicy, territorialVegetationObstacles]);
  const rowLayout = useMemo(() => buildLotRowLayout(lotEntries
    .filter(({ entity }) => entity.classification === 'SELLABLE_LOT')
    .map(({ entity, lot }) => ({
      id: entity.id, block: [entity.segmentId ?? '', lot.block ?? entity.parentEntityId ?? ''].join('/'),
      gridParent: entity.metadata.cartographicAreaOnly === true ? entity.parentEntityId ?? undefined : undefined,
      rings: entity.geometry.coordinates,
    })), lotLockObstacles), [lotEntries, lotLockObstacles]);
  const markerAnchors = useMemo(() => {
    const result = new Map<string, RowAnchor>();
    for (const { entity, lot } of lotEntries) {
      if ((!lot.cession && lot.status !== 'SOLD') || groupedPublicEntityIds.has(entity.id)) continue;
      const anchor = rowLayout.locate(entity.id);
      if (anchor) result.set(entity.id, anchor);
    }
    for (const group of publicCompanyGeometry) {
      const anchor = groupMarkerAnchor(group, rowLayout);
      if (anchor) result.set(anchor.id, anchor);
    }
    return result;
  }, [groupedPublicEntityIds, lotEntries, publicCompanyGeometry, rowLayout]);
  const cessionAnchors = useMemo(() => lotEntries.flatMap(({ entity, lot }) => {
    if (!lot.cession || !canInspectEntity(entity.id)
      || layerVisibility[entity.layerId] === false || (layerOpacity[entity.layerId] ?? 1) <= .015
      || (entityFiltersActive && !presentedMatchingEntityIds.has(entity.id))) return [];
    const anchor = markerAnchors.get(entity.id);
    return anchor ? [{ entity, anchor, fenasoja: lot.cession.marker === 'FENASOJA' }] : [];
  }), [lotEntries, markerAnchors, canInspectEntity, layerVisibility, layerOpacity, entityFiltersActive, presentedMatchingEntityIds]);

  const territorialExteriorObstacles = useMemo(() => {
    if (publicPolicy) return [];
    const localRing = (points: readonly (readonly [number, number])[]) => points.map(point => {
      const [x, z] = arenaSourceToLocal(point); return [x, z] as Coordinate;
    });
    return [
      ...circulationEntities.map(entity => entity.geometry.coordinates),
      ...(rearParkingAvailable ? REAR_PARKING_GROUND_SUPPORTS.map(entity => entity.geometry.coordinates) : []),
      ...PARK_ACCESS_SPATIAL_PLAN.roadSurfaces.map(surface => [surface.polygon.map(([x, z]): Coordinate => [x, z])]),
      ...PARK_ACCESS_SPATIAL_PLAN.sidewalkSurfaces.map(surface => [surface.polygon.map(([x, z]): Coordinate => [x, z])]),
      ...(shouldRenderArenaStructures(entities) ? [
        [localRing(ARENA_CANONICAL_LAYOUT.frontPlaza.sourcePolygon)],
        [localRing(arenaRect(ARENA_CANONICAL_LAYOUT.stairs.sourceBounds))],
        [ARENA_CANONICAL_LAYOUT.arenaFootprint.localPolygon.map(([x, z]): Coordinate => [x, z])],
        ...ARENA_CANONICAL_LAYOUT.pedestrianMasks.map(path => [path.localPolygon.map(([x, z]): Coordinate => [x, z])]),
      ] : []),
      ...(shouldRenderArenaCourts(entities) ? [
        [localRing(arenaRect(ARENA_FRONT_LAYOUT.multiSportCourt.sourceBounds))],
        [localRing(arenaRect(ARENA_FRONT_LAYOUT.sandVolleyballCourt.sourceBounds))],
        [localRing(ARENA_FRONT_LAYOUT.exporuralSmoothConcrete.sourcePolygon)],
      ] : []),
    ];
  }, [publicPolicy, rearParkingAvailable, entities, circulationEntities]);
  const selectedLunarTreeEntity = lunarCinematicActive ? lunarTreeEntity : selectedEntity
    && resolveStrategicLandmarkKind(selectedEntity) === 'lunar-tree'
    ? selectedEntity
    : null;
  const presentedSceneTrees = useMemo(() => {
    if (!selectedLunarTreeEntity) return rearRoadCompatibleSceneTrees;
    const bounds = strategicLandmarkBounds(selectedLunarTreeEntity);
    const memorialCenter = [
      bounds.centerX + APOLLO_XIV_LAYOUT.replicaOffset[0],
      bounds.centerZ + APOLLO_XIV_LAYOUT.replicaOffset[1],
    ] as const;
    return rearRoadCompatibleSceneTrees.filter((tree) => (
      treeRemainsVisibleWithSelectedApollo(tree, memorialCenter)
    ));
  }, [rearRoadCompatibleSceneTrees, selectedLunarTreeEntity]);
  // Both tree layers use the same leaf texture for the lifetime of this canvas.
  const needsLeafAtlas = rearRoadCompatibleSceneTrees.length > 0
    || (!isolatedArea && publicPolicy?.vegetationEnabled !== false);
  const parkLeafAtlas = useMemo(() => needsLeafAtlas ? createInternalLeafAtlas() : null, [needsLeafAtlas]);
  useEffect(() => () => parkLeafAtlas?.dispose(), [parkLeafAtlas]);
  useEffect(() => {
    if (!commercialMapDiagnosticsEnabled) return;
    gl.domElement.dataset.commercialMapInventory = JSON.stringify({
      entityIds: entities.map(entity => entity.id).sort(),
      presentedEntityIds: exteriorRenderedEntities.map(entity => entity.id).sort(),
      lotIds: lots.map(lot => lot.id).sort(),
      entitiesByType: entities.reduce<Record<string, number>>((counts, entity) => {
        counts[entity.classification] = (counts[entity.classification] ?? 0) + 1;
        return counts;
      }, {}),
      commercialTreeIds: rearRoadCompatibleSceneTrees.map(tree => tree.id).sort(),
      presentedCommercialTreeIds: presentedSceneTrees.map(tree => tree.id).sort(),
      treeCoverage: 'Canonical commercial tree layer; procedural territorial/access inventories are validated separately.',
    });
    gl.domElement.dataset.commercialMapInventoryCounts = JSON.stringify({
      entities: entities.length, presentedEntities: exteriorRenderedEntities.length,
      lots: lots.length, commercialTrees: rearRoadCompatibleSceneTrees.length,
      presentedCommercialTrees: presentedSceneTrees.length,
    });
    return () => {
      delete gl.domElement.dataset.commercialMapInventory;
      delete gl.domElement.dataset.commercialMapInventoryCounts;
    };
  }, [entities, exteriorRenderedEntities, gl, lots, presentedSceneTrees, rearRoadCompatibleSceneTrees]);
  useEffect(() => installExternalLotPresentationDiagnostics({
    entities, lots, scene: sceneObject, publicScene: Boolean(publicPolicy),
  }), [entities, lots, sceneObject, publicPolicy]);
  const parkAccessScope = parkAccessInfrastructureScopeForArea(isolatedArea);
  const parkAccessPresentation = useMemo(() => {
    const resolveOwners = (identifiers: readonly string[]) => {
      if (!parkAccessScope) return { visible: false, opacity: 0 };
      const identifierSet = new Set<string>(identifiers);
      const owners = entities.filter((entity) => identifierSet.has(entity.publicIdentifier));
      if (owners.some((entity) => layerVisibility[entity.layerId] === false)) {
        return { visible: false, opacity: 0 };
      }
      const filterStrength = entityFiltersActive
        && owners.length > 0
        && !owners.some((entity) => presentedMatchingEntityIds.has(entity.id))
        ? 0.28
        : 1;
      const opacity = owners.length > 0
        ? Math.min(...owners.map((entity) => layerOpacity[entity.layerId] ?? 1)) * filterStrength
        : 1;
      return { visible: opacity > 0.015, opacity };
    };
    const surfaceOwnerIdentifiers = parkAccessScope === 'exporural'
      ? EXPORURAL_PARK_ACCESS_SURFACE_OWNER_IDENTIFIERS
      : PARK_ACCESS_SURFACE_OWNER_IDENTIFIERS;
    return {
      surfaces: resolveOwners(surfaceOwnerIdentifiers),
      architecture: parkAccessScope === 'exporural'
        ? { visible: false, opacity: 0 }
        : resolveOwners(PARK_ACCESS_ARCHITECTURE_OWNER_IDENTIFIERS),
    };
  }, [
    entities,
    entityFiltersActive,
    layerOpacity,
    layerVisibility,
    parkAccessScope,
    presentedMatchingEntityIds,
  ]);
  const pavilion12ConcretePresent = parkAccessScope === 'all'
    && parkAccessPresentation.surfaces.visible && !hydrologicalModeActive;
  const treeSurfaceEntities = useMemo(() => withPavilion12TreeGroundSupport(
    rearParkingAvailable
      ? [...exteriorRenderedEntities, ...REAR_PARKING_GROUND_SUPPORTS]
      : exteriorRenderedEntities,
    pavilion12ConcretePresent,
  ), [exteriorRenderedEntities, pavilion12ConcretePresent, rearParkingAvailable]);
  const arenaFrontInfrastructurePresentation = useMemo(() => {
    const entityByIdentifier = new Map(entities.map((entity) => [entity.publicIdentifier, entity]));
    const resolvePresentation = (
      canRender: boolean,
      ownerIdentifiers: readonly string[],
    ) => {
      const owners = ownerIdentifiers
        .map((identifier) => entityByIdentifier.get(identifier))
        .filter((entity): entity is MapEntity => Boolean(entity));
      if (
        !canRender
        || owners.length !== ownerIdentifiers.length
        || owners.some((entity) => layerVisibility[entity.layerId] === false)
      ) return { visible: false, opacity: 0 };
      const filterStrength = entityFiltersActive
        && !owners.some((entity) => presentedMatchingEntityIds.has(entity.id))
        ? 0.28
        : 1;
      const opacity = Math.min(...owners.map((entity) => layerOpacity[entity.layerId] ?? 1)) * filterStrength;
      return { visible: opacity > 0.015, opacity };
    };
    return {
      arenaAccess: resolvePresentation(
        shouldRenderArenaAccess(entities),
        ARENA_FRONT_LAYOUT.arenaAccessOwners,
      ),
      arenaStructures: resolvePresentation(
        shouldRenderArenaStructures(entities),
        ARENA_FRONT_LAYOUT.arenaStructureOwners,
      ),
      courts: resolvePresentation(
        shouldRenderArenaCourts(entities),
        ARENA_FRONT_LAYOUT.courtOwners,
      ),
    };
  }, [entities, entityFiltersActive, layerOpacity, layerVisibility, presentedMatchingEntityIds]);
  const nationsDistrictPresentationAvailable = useMemo(
    () => shouldRenderNationsDistrict(entities),
    [entities],
  );
  const nationsDistrictPresentation = useMemo(() => {
    const entityByIdentifier = new Map(entities.map((entity) => [
      entity.publicIdentifier.trim().toLocaleUpperCase('pt-BR'),
      entity,
    ]));
    const owners = NATIONS_DISTRICT_REQUIRED_IDENTIFIERS
      .map((identifier) => entityByIdentifier.get(identifier))
      .filter((entity): entity is MapEntity => Boolean(entity));
    if (
      !nationsDistrictPresentationAvailable
      || owners.length !== NATIONS_DISTRICT_REQUIRED_IDENTIFIERS.length
      || owners.some((entity) => layerVisibility[entity.layerId] === false)
    ) return { visible: false, opacity: 0 };
    const filterStrength = entityFiltersActive
      && !owners.some((entity) => presentedMatchingEntityIds.has(entity.id))
      ? 0.28
      : 1;
    const opacity = Math.min(...owners.map((entity) => layerOpacity[entity.layerId] ?? 1)) * filterStrength;
    return { visible: opacity > 0.015, opacity };
  }, [
    entities,
    entityFiltersActive,
    layerOpacity,
    layerVisibility,
    nationsDistrictPresentationAvailable,
    presentedMatchingEntityIds,
  ]);
  const contextualLabel = useContextualMapLabel({
    selectedEntityId,
    hoveredEntityId,
    enabled: labelsVisible && !visitEnabled && !soyCinematicActive && !interiorEntity && !hydrologicalModeActive && !lunarCinematicActive && !christmasActive,
  });
  const contextualLabelEntities = useMemo(() => {
    const ids = [contextualLabel.selectedId, contextualLabel.hoveredId].filter(
      (id): id is string => Boolean(id),
    );
    if (ids.length === 0) return [];
    return exteriorRenderedEntities.filter((entity) => ids.includes(entity.id));
  }, [contextualLabel.hoveredId, contextualLabel.selectedId, exteriorRenderedEntities]);
  const rearRoadOwnerEntityIds = useMemo(() => new Map(
    entities.map((entity) => [entity.publicIdentifier, entity.id] as const),
  ), [entities]);

  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    invalidate();
    return () => { gl.shadowMap.autoUpdate = true; };
  }, [
    entities,
    gl,
    hydrologicalModeActive,
    interiorEntityId,
    invalidate,
    presentedSceneTrees,
    reducedGraphics,
    treesVisible,
  ]);

  useLayoutEffect(() => {
    // The exterior remains cached, but only the active inspection scene can
    // participate in picking. Layer 0 remains enabled for normal rendering.
    if (interiorEntityId) {
      sceneObject.children.forEach((object) => {
        if (object !== exteriorGroup.current && object !== exteriorGroup.current?.parent)
          object.traverse((child) => child.layers.enable(1));
      });
    }
    raycaster.layers.set(interiorEntityId ? 1 : 0);
    return () => { raycaster.layers.set(0); };
  }, [interiorEntityId, raycaster, sceneObject]);

  const amusementParkSelected = resolveStrategicLandmarkKind(
    selectedEntity ?? { publicIdentifier: '' },
  ) === 'amusement-park';
  // Global Night Mode extends the amusement-park night to the whole park; the
  // park focus alone still darkens the scene exactly as before.
  const parkExperienceSuppressed = salesModeActive || selectionWithoutFocus;
  const nightAtmosphereActive = amusementParkSelected && !parkExperienceSuppressed;
  const electricalNetworkVisible =
    (treesVisible || !!parkGrid) && !hydrologicalModeActive;

  const interiorKind = interiorEntity ? resolveStrategicLandmarkKind(interiorEntity) : null;
  const exteriorVisible = !interiorEntity || (!publicPolicy && interiorKind === 'commercial-pavilion'
    && interiorCameraRequest?.entityId !== interiorEntity.id);
  const interiorContent = interiorEntity && (
    interiorKind === 'commercial-pavilion'
      ? <CommercialPavilionInteriorScene entity={interiorEntity} entities={parkInterior?.entities ?? entities} lots={parkInterior?.lots ?? lots} reducedGraphics={reducedGraphics} onNavigate={handlePavilionInteriorNavigate} matchingEntityIds={matchingEntityIds} filtersActive={filtersActive} />
      : interiorKind === 'livestock-pavilion'
        ? <LivestockPavilionInteriorScene entity={interiorEntity} reducedGraphics={reducedGraphics} />
        : interiorKind === 'mirante-pavilion'
          ? <MiranteInteriorScene entity={interiorEntity} reducedGraphics={reducedGraphics} />
          : interiorKind === 'fenasoja-headquarters'
            ? <HeadquartersInteriorScene entity={interiorEntity} reducedGraphics={reducedGraphics} />
            : null
  );

  return (
    <>
      {publicPavilion ? <SunrisePostProcessing qualityTier="reduced" enabled={false} /> : publicPolicy && !naturalPark ? <PublicMapEnvironment extent={environmentExtent} ubiretamaPresentation={ubiretamaPresentation} /> : <NightAwareEnvironment
        staticDaylight={naturalPark}
        ubiretamaPresentation={ubiretamaPresentation}
        extent={environmentExtent}
        shadowExtent={shadowExtent}
        active={exteriorVisible}
        hydrologicalModeActive={hydrologicalModeActive}
        reducedGraphics={reducedGraphics}
        adaptiveQualityTier={renderQualityTier}
        nightMode={nightAtmosphereActive}
      />}
      {!publicPolicy && !publicPavilion && <UltraParkBridge
        exterior={exteriorVisible && !interiorEntity && !hydrologicalModeActive}
        treesVisible={treesVisible && !salesPresentationActive}
        leafAtlas={parkLeafAtlas}
        trees={presentedSceneTrees}
        surfaces={treeSurfaceEntities}
        tier={renderQualityTier}
      />}
      {christmasEnabled && !publicPolicy && <ChristmasLayer
        entities={entities}
        trees={territorialTrees}
        reduced={renderQualityTier === 'LOW'}
        night={nightAtmosphereActive}
      />}
      <InteriorCameraRequestContext.Provider value={setInteriorCameraRequest}>
        <PublicScenePolicyContext.Provider value={parkInterior?.policy ?? publicPolicy}>
          {interiorContent}
        </PublicScenePolicyContext.Provider>
        {!publicPavilion && <PublicContextGroup><group ref={exteriorGroup} visible={exteriorVisible}>
      {!publicPolicy && (!isolatedArea || isolatedArea === 'exporural')
        && (!segmentOverride || segmentOverride.id === 'exporural')
        && (!activeSegmentId || activeSegmentId === 'exporural')
        && !hydrologicalModeActive && !salesPresentationActive
        && entities.some(entity => entity.publicIdentifier === 'Q-R-01')
        && <SoyHarvestLayer isolated={isolatedArea === 'exporural'}/>}
      {!isolatedArea && (
        <group visible={!hydrologicalModeActive}>
          <ReferenceUnderlay calibration={calibration} />
        </group>
      )}
      <RoadInfrastructure
        entities={circulationEntities}
        ubiretamaPresentation={ubiretamaPresentation}
        suppressedSurfaceIdentifiers={parkAccessScope === 'all'
          && parkAccessPresentation.surfaces.visible && !hydrologicalModeActive
          ? PARK_ACCESS_DETAILED_ROAD_SURFACE_IDENTIFIERS : undefined}
        selectedEntityId={selectedEntityId}
        matchingEntityIds={matchingEntityIds}
        filtersActive={filtersActive}
        layerOpacity={layerOpacity}
        reducedGraphics={reducedGraphics}
      />
      {(!isolatedArea || isolatedArea === COMMERCIAL_MAP_SEGMENT_IDS.industry) && (
        <EssentialSceneLayer id="site-context">
        <group visible={!hydrologicalModeActive}>
          <CommercialSiteEnvironmentLayer
            entities={siteEnvironmentEntities}
            preserveVisitGroundPlacement={visitEnabled}
            activeOwnerIdentifiers={activeSiteEnvironmentOwnerIdentifiers}
            reducedGraphics={reducedGraphics}
          />
          <NightAwareRestaurantFrontage
            entities={nonLotEntities}
            trees={presentedSceneTrees}
            reducedGraphics={reducedGraphics}
            vegetationVisible={treesVisible}
            night={nightAtmosphereActive}
          />
        </group>
        </EssentialSceneLayer>
      )}
      {!isolatedArea && (
        <EssentialSceneLayer id="quadras-context">
        <group visible={!hydrologicalModeActive}>
          <QuadrasABEnvironmentLayer
            entities={siteEnvironmentEntities}
            preserveVisitGroundPlacement={visitEnabled}
            reducedGraphics={reducedGraphics}
          />
        </group>
        </EssentialSceneLayer>
      )}
      {!isolatedArea && (
        <group visible={!hydrologicalModeActive}>
          <EssentialSceneLayer id="rear-environment">
          <RearParkEnvironmentLayer
            leafAtlas={parkLeafAtlas}
            ubiretamaPresentation={ubiretamaPresentation}
            reducedGraphics={reducedGraphics}
            preserveVisitTreePlacement={visitEnabled}
            vegetationVisible={treesVisible}
          />
          </EssentialSceneLayer>
          {!salesPresentationActive && (
            <EssentialSceneLayer id="residential-district">
            <NightAwareResidentialDistrict
              reducedGraphics={reducedGraphics}
              vegetationVisible={treesVisible}
              nightMode={nightAtmosphereActive}
            />
            <EtniasAdjacentSiteLayer vegetationVisible={treesVisible} reducedGraphics={reducedGraphics} />
            </EssentialSceneLayer>
          )}
          {/* Rear approaches and external roads share one polygon union. */}
          <RegionalHighwayNetwork
            ubiretamaPresentation={ubiretamaPresentation}
            reducedGraphics={reducedGraphics}
            visible={!hydrologicalModeActive && rearRoadPresentation.visible}
            opacity={rearRoadPresentation.opacity}
            ownerEntityIdByIdentifier={rearRoadOwnerEntityIds}
            hoverEnabled={PRECISE_HOVER_CAPABLE}
            onSelect={handleEntitySelect}
            onHover={handleEntityHover}
            onFocus={handleEntityFocus}
            onCursor={setCanvasCursor}
          />
        </group>
      )}
      {rearParkingAvailable && (
        <EssentialSceneLayer id="parking-context">
        <RearParkingLayer
          active={rearParkingEnabled}
          reducedGraphics={reducedGraphics}
          labelsVisible={labelsVisible && !visitEnabled}
          opacity={parkingPresentation.opacity}
        />
        </EssentialSceneLayer>
      )}
      <EventCenterForecourt entities={entities} reducedGraphics={reducedGraphics}
        visible={!hydrologicalModeActive && exteriorRenderedEntities.some(e => e.publicIdentifier === 'C1'
          && ((layerOpacity[e.layerId] ?? 1) > 0.015 || selectedEntityId === e.id))} />
      {parkAccessScope && <VisitorGateFences entities={entities} reducedGraphics={reducedGraphics}
        visible={!hydrologicalModeActive && exteriorRenderedEntities.some(e => isVisitorGrilleGate(e.publicIdentifier)
          && ((layerOpacity[e.layerId] ?? 1) > 0.015 || selectedEntityId === e.id))} />}
      {parkAccessScope && (
        <group visible={!hydrologicalModeActive}>
          {parkAccessScope === 'all' && (
            <EssentialSceneLayer id="access-environment">
            <ParkAccessEnvironmentLayer
              reducedGraphics={reducedGraphics}
              preserveVisitTreePlacement={visitEnabled}
              surfacesVisible
              vegetationVisible={treesVisible}
            />
            </EssentialSceneLayer>
          )}
          <ParkAccessInfrastructure
            reducedGraphics={reducedGraphics}
            cadastralRoads={circulationEntities}
            scope={parkAccessScope}
            surfacesVisible={parkAccessPresentation.surfaces.visible}
            surfaceOpacity={parkAccessPresentation.surfaces.opacity}
            architectureVisible={parkAccessScope === 'all'
              && parkAccessPresentation.architecture.visible}
            architectureOpacity={parkAccessPresentation.architecture.opacity}
          />
        </group>
      )}
      {replay && <TimelineLots session={replay} />}
      <group visible={!replay} userData={{ publicActive: true }}><BatchedLots
        obstacles={lotLockObstacles}
        confirmationObstacles={externalMarkerObstacles}
        salesSelectedLotIds={interactiveEntityIds ? EMPTY_PUBLIC_SALES : salesSelectedLotIds}
        groupedPublicEntityIds={groupedPublicEntityIds}
        markerAnchors={markerAnchors}
        entries={lotEntries}
        selectedEntityId={selectedEntityId}
        hoveredEntityId={hoveredEntityId}
        matchingEntityIds={presentedMatchingEntityIds}
        filtersActive={entityFiltersActive}
        infrastructureMode={hydrologicalModeActive}
        layerOpacity={layerOpacity}
        segmentByEntity={segmentByEntity}
        onSelect={handleEntitySelect}
        onHover={handleEntityHover}
        onFocus={handleEntityFocus}
        onCursor={setCanvasCursor}
      />
      {publicCompanyGeometry.length > 0 && <PublicSoldContours
        groups={publicCompanyGeometry}
        selectedEntityId={selectedEntityId}
        hoveredEntityId={hoveredEntityId}
      />}
      {publicLabelLayout && publicLotNumberInventory && <PublicLotNumbers inventory={publicLotNumberInventory}
        renderedEntities={publicDisplayedLotEntities} selectedEntityId={selectedEntityId} layout={publicLabelLayout} markerAnchors={markerAnchors} />}
      </group>
      <PavilionConnectedComplex
        entities={pavilionComplexEntities}
        visible={pavilionArchitectureVisible}
        selectedEntityId={selectedEntityId}
        layerOpacity={layerOpacity}
      />
      <PavilionTreePitEdges
        entities={pavilionComplexEntities}
        visible={pavilionArchitectureVisible}
      />
      {brigadaWing && <BrigadaMilitaryWing
        layout={brigadaWing}
        visible={!interiorEntity && brigadaWingPresentationAvailable && brigadaWingOpacity > 0.015}
        toneDown={1 - brigadaWingOpacity * (entityFiltersActive
          && !presentedMatchingEntityIds.has(brigadaWing.entityId) && selectedEntityId !== brigadaWing.entityId ? 0.42 : 1)}
        selected={selectedEntityId === brigadaWing.entityId}
        hovered={hoveredEntityId === brigadaWing.entityId}
        cutaway={selectedEntityId === brigadaWing.pavilion3EntityId && !COMMERCIAL_MAP_CANONICAL_CONTENT.reducedGraphics}
      />}
      <BrigadaMilitaryWingConnection
        entities={pavilionComplexEntities}
        visible={!interiorEntity && brigadaWingPresentationAvailable}
        selectedEntityId={selectedEntityId}
        layerOpacity={layerOpacity}
      />
      {structuralEntities.map((entity) => {
        const kind = resolveStrategicLandmarkKind(entity);
        const mesh = (
        <PublicContextGroup active={publicPolicy?.activeScope.has(entity.id) ?? false}><EntityMesh
          key={entity.id}
          entity={entity}
          segment={segmentByEntity.get(entity.id) ?? null}
          selected={selectedEntityId === entity.id}
          hovered={hoveredEntityId === entity.id}
          filtersActive={entityFiltersActive}
          infrastructureMode={hydrologicalModeActive}
          nationsDistrictPresentationAvailable={nationsDistrictPresentationAvailable}
          exporuralSteakhousePresentationAvailable={exporuralSteakhousePresentationAvailable}
          brigadaWingPresentationHeight={brigadaWingPresentationAvailable && entity.id === brigadaWing?.entityId
            ? brigadaWing.height : undefined}
          visitorGatePresentation={visitorGateProfiles.get(entity.publicIdentifier)}
          exporuralRestroomEntityId={exporuralRestroomEntityId}
          reducedTruckGraphics={kind === 'chopp-truck' && renderQualityTier === 'LOW'}
          pavilionExteriorLift={entity.publicIdentifier === 'B8' ? pavilion5ExteriorLift : undefined}
          reducedPavilionGraphics={entity.publicIdentifier === 'B8' && renderQualityTier === 'LOW'}
          suspendParkExperience={kind === 'amusement-park' && parkExperienceSuppressed}
          isMatch={presentedMatchingEntityIds.has(entity.id)}
          layerOpacity={layerOpacity[entity.layerId] ?? 1}
          sceneCenter={sceneCenter}
          sceneDiagonal={extent.diagonal}
          onSelect={handleEntitySelect}
          onHover={handleEntityHover}
          onFocus={handleEntityFocus}
          onEnterInterior={handleEnterInterior}
          onCursor={setCanvasCursor}
          moduleStateById={selectedEntityId === entity.id ? selectedPavilionModuleState : undefined}
        />
        {kind === 'gate-nine-tanks' && <GateNineCommunicationTower
          entities={entities}
          active={!hydrologicalModeActive && (selectedEntityId === entity.id || (layerOpacity[entity.layerId] ?? 1) > 0.015)}
          opacity={(layerOpacity[entity.layerId] ?? 1) * (entityFiltersActive && !presentedMatchingEntityIds.has(entity.id)
            && selectedEntityId !== entity.id ? 0.42 : 1)}
          reducedGraphics={reducedGraphics}
        />}</PublicContextGroup>
        );
        // These authored landmarks are essential park content; keep their
        // EntityMesh identity and picking props intact after one-time admission.
        // Lunar memorial retains its zero-intensity engine light in Stage 1:
        // late insertion would change every lit shader's global light count.
        if (kind === 'amusement-park') {
          return <EssentialSceneLayer key={entity.id} id={`landmark:${entity.id}`}>{mesh}</EssentialSceneLayer>;
        }
        if (publicPolicy && kind === 'fenasoja-headquarters') {
          return salesPresentationActive
            ? null
            : <EssentialSceneLayer key={entity.id} id={`landmark:${entity.id}`}>{mesh}</EssentialSceneLayer>;
        }
        return <group key={entity.id}>{mesh}</group>;
      })}
      <EssentialSceneLayer id="nations-context">
      <NationsDistrict
        visible={nationsDistrictPresentation.visible && !salesPresentationActive}
        opacity={nationsDistrictPresentation.opacity}
        reducedGraphics={reducedGraphics}
      />
      </EssentialSceneLayer>
      {(arenaFrontInfrastructurePresentation.arenaStructures.visible
        || arenaFrontInfrastructurePresentation.arenaAccess.visible
        || arenaFrontInfrastructurePresentation.courts.visible) && (
        <EssentialSceneLayer id="arena-context">
        <ArenaFrontInfrastructure
          reducedGraphics={reducedGraphics}
          showArenaStructures={arenaFrontInfrastructurePresentation.arenaStructures.visible}
          showArenaAccess={arenaFrontInfrastructurePresentation.arenaAccess.visible}
          showCourts={arenaFrontInfrastructurePresentation.courts.visible}
          arenaStructuresOpacity={arenaFrontInfrastructurePresentation.arenaStructures.opacity}
          arenaAccessOpacity={arenaFrontInfrastructurePresentation.arenaAccess.opacity}
          courtsOpacity={arenaFrontInfrastructurePresentation.courts.opacity}
        />
        </EssentialSceneLayer>
      )}
      {(!publicPolicy || naturalPark) && <EssentialSceneLayer id="vegetation">
      <CommercialTreeLayer
        leafAtlas={parkLeafAtlas}
        trees={presentedSceneTrees}
        surfaceEntities={treeSurfaceEntities}
        visible={treesVisible && !hydrologicalModeActive && !salesPresentationActive}
        reducedGraphics={reducedGraphics}
        qualityTier={renderQualityTier}
      />
      </EssentialSceneLayer>}
              {!naturalPark && (
                <EssentialSceneLayer id="electrical-detail">
                  <CommercialElectricalInfrastructureLayer
                    resolvedScene={electricalSceneLayout}
                    nodes={electricalModels.nodes}
                    connections={electricalModels.connections}
                    surfaceEntities={entities}
                    rearRoadsActive={!isolatedArea}
                    visible={electricalNetworkVisible}
                    reducedGraphics={reducedGraphics}
                  />
                </EssentialSceneLayer>
              )}
              {!publicPolicy && extras.night_enabled && (
                <DeferredSceneLayer id="night-lighting" priority={12}>
                  <NightLightingLayer
                    resolvedScene={electricalSceneLayout}
                    nodes={electricalModels.nodes}
                    connections={electricalModels.connections}
                    surfaceEntities={entities}
                    rearRoadsActive={!isolatedArea}
                    polesVisible={electricalNetworkVisible}
                    reducedGraphics={reducedGraphics}
                  />
                </DeferredSceneLayer>
              )}
      {!publicPolicy && extras.hydrology_enabled && sceneHydrologicalInfrastructure.nodes.length > 0 && <DeferredSceneLayer id="hydrology" priority={10}>
        <CommercialHydrologicalInfrastructureLayer
          nodes={sceneHydrologicalInfrastructure.nodes}
          segments={sceneHydrologicalInfrastructure.segments}
          surfaceEntities={exteriorRenderedEntities}
          active={hydrologicalModeActive}
          prepare
          reducedGraphics={reducedGraphics}
          onSelect={handleHydrologicalSelect}
        />
      </DeferredSceneLayer>}
      {!publicPolicy && extras.rain_enabled && <DeferredSceneLayer id="rain" priority={5}>
        <CommercialMapRainLayer entities={entities} qualityTier={renderQualityTier} active={!interiorEntity && !salesPresentationActive} />
      </DeferredSceneLayer>}
              {!parkObjects &&
                !replay &&
                contextualLabelEntities
                  .filter(
                    (entity) =>
                      (publicPolicy?.mode === "public-park" ||
                        !groupedPublicEntityIds.has(entity.id)) &&
                      (!parkingInspectionOpen ||
                        ["PAVILHAO-09", "D5", "PISTA-CAMPEIRA", "J"].includes(
                          entity.publicIdentifier,
                        )),
                  )
                  .map((entity) => (
        <EntityLabel
          key={`label:${entity.id}`}
          entity={entity}
          lot={lotByEntity.get(entity.id)}
          selected={contextualLabel.selectedId === entity.id}
          hovered={contextualLabel.hoveredId === entity.id}
          filtersActive={entityFiltersActive}
          isMatch={presentedMatchingEntityIds.has(entity.id)}
          cinematicHidden={lunarCinematicActive}
          gastronomyAnchor={entity.id === selectedEntityId ? selectedGastronomyAnchor : undefined}
          pavilion5ExteriorLift={entity.publicIdentifier === 'B8' ? pavilion5ExteriorLift : undefined}
          parkPreview={publicPolicy?.mode === 'public-park'}
        />
      ))}
      {technicalValidationAllowed
        && isolatedArea === 'exporural'
        && technicalValidationVisible
        && !hydrologicalModeActive
        && (
          <TechnicalValidationOverlay
            entities={exteriorRenderedEntities}
            lots={lots}
          />
        )}
      {!isolatedArea && !hydrologicalModeActive && rearRoadDebugVisible && RearRoadValidationOverlay && (
        <Suspense fallback={null}>
          <RearRoadValidationOverlay />
        </Suspense>
      )}
      {!isolatedArea && !hydrologicalModeActive && quadrasABDebugVisible && QuadrasABValidationOverlay && (
        <Suspense fallback={null}>
          <QuadrasABValidationOverlay />
        </Suspense>
      )}
      {!replay && cessionAnchors.length > 0 && !interiorEntity && !visitEnabled && !hydrologicalModeActive
        && !lunarCinematicActive && !soyCinematicActive && !christmasActive && !sunriseRunning && !parkingInspectionOpen &&
        <CessionMarkers entries={cessionAnchors} />}
      {!fixedOverview && showGastronomyMarkers && (
          <ExteriorGastronomyMarkers
            anchors={gastronomyMarkerAnchors}
            focused={gastronomyFocused}
            selectedId={positionedFoodPoint?.id ?? selectedEntityId}
            night={nightAtmosphereActive}
            qualityTier={renderQualityTier}
            onSelectPoint={handleGastronomyPointSelect}
          />
        )}
      {!fixedOverview && pavilionMarkerAnchors.length > 0 && <ExteriorPavilionMarkers
        anchors={pavilionMarkerAnchors}
        visible={!sunriseRunning}
        night={nightAtmosphereActive}
        qualityTier={renderQualityTier}
      />}
        </group></PublicContextGroup>}
      </InteriorCameraRequestContext.Provider>
      {!fixedOverview && <CameraRig
        inputEnabled={!parkObjects || active}
        replay={replay}
        timelineViewReader={timelineViewReader}
        christmasEnabled={christmasEnabled}
        selectedEntity={selectionWithoutFocus ? null : positionedFoodPoint ?? selectedEntity}
        interiorEntity={interiorEntity}
        interiorRequest={interiorCameraRequest}
        extent={extent}
        lunarTreeEntity={lunarTreeEntity}
        isolatedArea={isolatedArea}
        exteriorRenderedEntities={cameraFramingEntities}
        resolvedSegmentByEntity={resolvedSegmentByEntity}
        gastronomyStructureIds={gastronomyStructureIds}
        segmentOverride={segmentOverride}
        publicFocusEntityIds={publicFocusEntityIds}
        publicCompanyPresentation={publicCompanyGroups !== undefined}
        publicCompanyFocus={publicCompanyFocusCommand}
        initialPublicView={initialPublicView}
        hydrologicalModeActive={hydrologicalModeActive}
        pavilion5ExteriorLift={pavilion5ExteriorLift}
      />}
      {parkObjects}
      {(!sceneInteriorEntityId || (interiorCameraRequest?.entityId === interiorEntity?.id && interiorCameraRequest?.pavilion)) && publicParkOverlay?.(publicLabelLayout)}
      {publicLabelLayout && <PublicMapLabelLayoutFrame layout={publicLabelLayout} />}
      <RuntimeFrameDiagnostics />
      {publicPolicy && labelsVisible && !interiorEntity && <TerritorialOrientation entities={entities} lots={lots} roads={circulationEntities} policy={publicPolicy} publicLabelLayout={publicLabelLayout} />}
      {!publicPolicy && !publicPavilion && labelsVisible && !interiorEntity && !visitEnabled && !soyCinematicActive && !christmasActive && !hydrologicalModeActive && !lunarCinematicActive && (
        <TerritorialOrientation
          entities={territorialLabelEntities}
          lots={lots}
          roads={territorialLabelRoads}
          obstacles={territorialVegetationObstacles}
          exteriorBlockObstacles={territorialExteriorObstacles}
        />
      )}
      {visitEnabled && !publicPolicy && !publicPavilion && <VisitFeatureBoundary><Suspense fallback={null}>
        <VisitMode entities={entities} lots={lots} trees={presentedSceneTrees} electricalPlacements={electricalSceneLayout.placements} siteEnvironmentEntities={siteEnvironmentEntities} pavilion12ConcretePresent={pavilion12ConcretePresent}/>
      </Suspense></VisitFeatureBoundary>}
      {commercialMapDiagnosticsEnabled && <LightingPerformanceProbe />}
      {LateralDistrictQaScene && (window.location.pathname === '/__dev/commercial-map-rendering' || (import.meta.env.DEV && new URLSearchParams(window.location.search).has('groundQa')))
        && <Suspense fallback={null}><LateralDistrictQaScene />{TerritoryQa && <TerritoryQa />}</Suspense>}
      {!fixedOverview && <><NavigationInteractionCoordinator
        onHover={setHoveredEntityId}
        onCursor={setCanvasCursor}
      />
      {!publicPolicy && !publicPavilion && <><StrategicLandmarkSelectionShaderWarmup />
      <DeferredSceneLayer id="interior-shaders" priority={140} waitForMilestone="interior-preparation:end">
      <CommercialMapInteriorShaderWarmup reducedGraphics={reducedGraphics} />
      </DeferredSceneLayer>
      <DeferredSceneLayer id="physics-module" priority={150} waitForMilestone="physics-preparation:end">
        <DeferredPhysicsPreload />
      </DeferredSceneLayer></>}
      <CommercialMapSceneShaderWarmup preparePost={!publicPolicy && !publicPavilion} />
      <CommercialMapInteractiveBoot pauseHydrationWhenHidden={Boolean(parkObjects)} /></>}
    </>
  );
});

function AdaptiveCommercialMapScene({
  sceneProps,
  active,
  qualityPreference,
  initialQualityState,
  capabilityHints,
}: {
  sceneProps: CommercialMapCanvasProps;
  active: boolean;
  qualityPreference: ParkQualityPreference;
  initialQualityState: ReturnType<typeof createInitialCommercialMapQualityState>;
  capabilityHints: ReturnType<typeof readCommercialMapDeviceCapabilityHints>;
}) {
  const [adaptiveTier, setAdaptiveTier] = useState(initialQualityState.tier);
  const handleQualityChange = useCallback((next: {
    sceneTier: CommercialMapQualityTier;
  }) => {
    setAdaptiveTier((current) => current === next.sceneTier ? current : next.sceneTier);
  }, []);
  // Structural meshes do not consume this budget; sales cannot raise effects.
  const renderQualityTier = adaptiveTier;

  return (
    <>
      <CommercialMapAdaptiveQualityController
        active={active}
        reducedGraphics={qualityPreference === 'fluidity'}
        qualityPreference={qualityPreference}
        initialState={initialQualityState}
        capabilityHints={capabilityHints}
        onQualityChange={handleQualityChange}
      />
      <Profiler id="CommercialMapScene" onRender={recordCommercialMapProfiler}>
        <CommercialParkScene
          {...sceneProps}
          renderQualityTier={renderQualityTier}
        />
      </Profiler>
    </>
  );
}

export const CommercialMapCanvas = memo(function CommercialMapCanvas(props: CommercialMapCanvasProps) {
  const useSceneVisitStore = useParkExtension(useVisitStore);
  const sceneSoyHarvestCameraOwned = useParkCameraLease(
    isSoyHarvestCameraOwned,
  );
  const sceneChristmasCameraOwned = useParkCameraLease(isChristmasCameraOwned);
  const parkStore = useParkStore();
  // Keep coverage out of the memoized Scene's props: its geometry is unchanged.
  const { presentationVisible = true, ...sceneProps } = props;
  const bootSessionInitialized = useRef(false);
  if (!bootSessionInitialized.current) {
    bootSessionInitialized.current = true;
    // A lazy page factory runs only once in an SPA. A new Canvas still needs
    // its own readiness session after leaving and returning to the map.
    if (props.active !== false && getCommercialMapBootSnapshot().interactive) beginCommercialMapBoot();
  }
  const {
    entities,
    isolatedArea,
    active = true,
  } = props;
  const setSelectedEntityId = useCommercialMapStore((state) => state.setSelectedEntityId);
  const setSelectedHydrologicalElementId = useCommercialMapStore(
    (state) => state.setSelectedHydrologicalElementId,
  );
  const hydrologyEnabled = useMapFeatures().hydrology_enabled;
  const management = !props.publicViewer && !props.publicScenePolicy;
  const appearance = useCommercialMapStore((state) => management ? state.appearance : props.publicScenePolicy?.mode === 'public-park' ? 'warm-natural' : 'classic');
  const qualityPreference = useCommercialMapStore((state) => management ? state.qualityPreference : 'auto');
  const canvasCleanup = useRef<(() => void) | null>(null);
  const canvasState = useRef<(() => RootState) | null>(null);
  const capabilityHints = useRef(readCommercialMapDeviceCapabilityHints()).current;
  const initialViewport = useRef({
    width: typeof window === 'undefined' ? 1366 : window.innerWidth,
    height: typeof window === 'undefined' ? 768 : window.innerHeight,
    dpr: typeof window === 'undefined' ? 1 : window.devicePixelRatio,
  });
  const initialQaTier = useRef(readCommercialMapQaQualityTier(commercialMapDiagnosticsEnabled, typeof window === 'undefined' ? '' : window.location.search)).current;
  const initialQualityState = useRef({ ...createInitialCommercialMapQualityState({
    viewportWidth: initialViewport.current.width,
    viewportHeight: initialViewport.current.height,
    devicePixelRatio: initialViewport.current.dpr,
    capabilityHints: { ...capabilityHints, qualityPreference },
  }), ...(initialQaTier ? { tier: initialQaTier } : {}) }).current;
  const initialPixelRatio = useRef(resolveCommercialMapQualityPixelRatio({
    qualityPreference,
    devicePixelRatio: initialViewport.current.dpr,
    viewportWidth: initialViewport.current.width,
    viewportHeight: initialViewport.current.height,
    qualityTier: initialQualityState.tier,
  })).current;
  const extent = useMemo(
    () => getSceneExtent(
      entities,
      [
        ...(parkAccessVisibleInArea(isolatedArea) ? PARK_ACCESS_SCENE_SUPPORT_POINTS : []),
        ...(rearParkingVisibleInArea(isolatedArea) ? REAR_PARKING_SCENE_SUPPORT_POINTS : []),
        ...(!isolatedArea ? REAR_ROAD_SCENE_SUPPORT_POINTS : []),
      ],
    ),
    [entities, isolatedArea],
  );
  const initialRenderConfig = useRef<{
    camera: { position: [number, number, number]; fov: number; near: number; far: number };
    renderer: { antialias: boolean; alpha: boolean; powerPreference: 'high-performance'; preserveDrawingBuffer: boolean };
  } | null>(null);
  if (!initialRenderConfig.current) {
    const initialDirection = new THREE.Vector3(0.04, 0.72, 0.69).normalize();
    const publicViewport = props.publicScenePolicy ? document.querySelector('.public-map-body')?.getBoundingClientRect() : null;
    const initialAspect = (publicViewport?.width ?? initialViewport.current.width) / Math.max(publicViewport?.height ?? initialViewport.current.height, 1);
    const initialExtent = props.publicScenePolicy?.focusBounds ?? extent;
    const initialCameraBounds = resolveCommercialMapCameraDistanceBounds({
      bounds: initialExtent,
      verticalFovDegrees: 38,
      aspect: initialAspect,
    });
    const requestedInitialDistance = fitDistanceForDirection(
      initialExtent,
      38,
      initialAspect,
      initialDirection,
      1.1,
    );
    const initialTarget = new THREE.Vector3(initialExtent.centerX, 0, initialExtent.centerZ);
    const initialDistance = THREE.MathUtils.clamp(
      requestedInitialDistance,
      initialCameraBounds.minDistance,
      initialCameraBounds.maxDistance,
    );
    const initialCameraPosition = initialTarget.clone().add(
      initialDirection.multiplyScalar(initialDistance),
    );
    initialRenderConfig.current = {
      camera: {
        position: initialCameraPosition.toArray() as [number, number, number],
        fov: 38,
        near: Math.max(0.05, initialDistance / 1600),
        far: resolveCommercialMapCameraFarPlane(extent, initialCameraBounds.maxDistance),
      },
      renderer: {
        // Full/balanced use SMAA in the offscreen composer. Reduced and every
        // interior render directly, so default-framebuffer MSAA must remain
        // available or mobile roof/road edges would have no AA at all.
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      },
    };
  }

  const parkRenderer = props.publicScenePolicy?.mode === 'public-park';
  const parkShadows = parkRenderer && initialQualityState.tier === 'HIGH' && initialViewport.current.width >= 900;
  useLayoutEffect(() => () => {
    const state = canvasState.current?.();
    if (parkRenderer && state) releasePublicParkRenderer(state.scene, state.gl);
  }, [parkRenderer]);

  useSceneResource(canvasCleanup, (cleanup) => {
    cleanup.current?.();
    cleanup.current = null;
  });

  const createRenderer = useCallback((defaults: { canvas: unknown }) => {
    const canvas = defaults.canvas as HTMLCanvasElement;
    markCommercialMapStage('renderer:create:start');
    markCommercialMapStage('webgl-context:start');
    const configuration = { canvas, ...initialRenderConfig.current!.renderer };
    const context = canvas.getContext('webgl2', {
      alpha: false, antialias: true, depth: true, stencil: false,
      premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance',
    }) as WebGL2RenderingContext | null;
    markCommercialMapStage('webgl-context:end');
    const renderer = new THREE.WebGLRenderer({ ...configuration, ...(context ? { context } : {}) });
    markCommercialMapStage('renderer:create:end');
    return renderer;
  }, []);

  return (
    <>
    <Canvas
      className="commercial-map-canvas"
      events={createCommercialMapEvents}
      frameloop={presentationVisible ? 'demand' : 'never'}
      camera={initialRenderConfig.current.camera}
      dpr={canvasState.current?.().viewport.dpr ?? initialPixelRatio}
      shadows={props.publicScenePolicy ? parkShadows && STATIC_PARK_SHADOWS : COMMERCIAL_MAP_SHADOW_MAP_CONFIG}
      gl={createRenderer}
        onCreated={({ gl, scene, camera, get }) => {
          canvasState.current = get;
          markCommercialMapStage('canvas-created');
          canvasCleanup.current?.();
          const unbind = bindParkCanvas(gl.domElement, parkStore);
          // The renderer survives Suspense while entering a pavilion. A child's
          // effect cleanup must not invalidate the canvas's hydrology owner.
          let disposed = false;
          let releaseHydrology: (() => void) | undefined;
          if (management && hydrologyEnabled) {
            void import("../../utils/hydrologyPreparationResource")
              .then((module) => {
                if (!disposed)
                  releaseHydrology = module.retainHydrologyPreparationOwner(
                    gl.domElement,
                  );
              })
              .catch(() => {
                /* The optional layer can still retry on demand. */
              });
          }
          // Infrastructure owns this guard only while its retained overlay accepts input.
          const disposeGestureGuard = props.parkObjects ? undefined : registerMapGestureGuard(gl.domElement);
          const disposeDiagnostics = registerCommercialMapRuntimeDiagnostics({ gl, scene, camera });
          if (commercialMapDiagnosticsEnabled) gl.debug.onShaderError = (context, program, vertex, fragment) => {
            gl.domElement.dataset.commercialMapShaderError = JSON.stringify({ program: context.getProgramInfoLog(program), vertex: context.getShaderInfoLog(vertex), fragment: context.getShaderInfoLog(fragment) });
          };
          const renderShadows = gl.shadowMap.render;
          gl.shadowMap.render = (...args: Parameters<typeof renderShadows>) => {
            if (!gl.shadowMap.enabled || (!gl.shadowMap.autoUpdate && !gl.shadowMap.needsUpdate) || !args[0].length) {
              return renderShadows.apply(gl.shadowMap, args);
            }
            markCommercialMapStage('shadow-preparation:start');
            try { return renderShadows.apply(gl.shadowMap, args); }
            finally {
              markCommercialMapStage('shadow-preparation:end');
              gl.shadowMap.render = renderShadows;
            }
          };
          canvasCleanup.current = () => {
            gl.shadowMap.render = renderShadows;
            disposeDiagnostics();
            disposed = true;
            releaseHydrology?.();
            unbind();
            disposeGestureGuard?.();
          };
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.toneMappingExposure;
          gl.domElement.style.cursor = 'grab';
      }}
      onPointerMissed={(event) => {
        if (props.replay) return;
          if (
            useSceneVisitStore.getState().enabled ||
            sceneSoyHarvestCameraOwned() ||
            sceneChristmasCameraOwned()
          )
            return;
          if (!isMapSelectionClick(undefined, event)) return;
          // Empty-ground orbit/pan must not close parking or reset a close-up camera.
          const interactionState = parkStore.getState();
        if (interactionState.parkingInspectionOpen || interactionState.cameraNavigating) return;
        if (interactionState.hydrologicalModeActive) {
          setSelectedHydrologicalElementId(null);
          return;
        }
        if (interactionState.interiorEntityId) {
            parkStore.getState().setSelectedModuleId(null);
          return;
        }
        setSelectedEntityId(null);
      }}
    >
      {/* Adaptive DPR stays imperative inside this child. Visibility can
          reconfigure Canvas, so its prop echoes the current canonical R3F
          DPR instead of restoring the obsolete initial value. */}
      <CommercialMapPresentation visible={presentationVisible}>
      <ParkAppearanceContext.Provider value={appearance}>
      <PublicScenePolicyContext.Provider value={props.publicScenePolicy ?? null}><PublicMaterialPool><AdaptiveCommercialMapScene
        sceneProps={sceneProps}
        active={active && presentationVisible}
        qualityPreference={qualityPreference}
        initialQualityState={initialQualityState}
        capabilityHints={capabilityHints}
      /></PublicMaterialPool></PublicScenePolicyContext.Provider>
      </ParkAppearanceContext.Provider>
      </CommercialMapPresentation>
    </Canvas>
    <LunarLaunchHud active={active && presentationVisible} />
    <InteriorViewControls entities={props.parkInterior?.entities ?? entities} active={active && presentationVisible} />
    </>
  );
});
