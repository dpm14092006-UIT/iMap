import { OptimizeRouteUseCase } from './modules/optimization/application/use-cases/OptimizeRouteUseCase.js';
import { VietmapMatrixProvider } from './modules/optimization/infrastructure/providers/VietmapMatrixProvider.js';
import { ExactTourStrategy } from './modules/optimization/domain/strategies/ExactTourStrategy.js';
import { TwoOptStrategy } from './modules/optimization/domain/strategies/TwoOptStrategy.js';
import { OptimizationController } from './modules/optimization/presentation/OptimizationController.js';
import { ExplorePlacesUseCase } from './modules/route-stops/application/use-cases/ExplorePlacesUseCase.js';
import { RouteStopsController } from './modules/route-stops/presentation/RouteStopsController.js';
import { FindRouteStopsUseCase } from './modules/route-stops/application/use-cases/FindRouteStopsUseCase.js';
import { VietmapStopPlaceProvider } from './modules/route-stops/infrastructure/providers/VietmapStopPlaceProvider.js';
import { AiStopIntentParser } from './modules/route-stops/infrastructure/providers/AiStopIntentParser.js';
import { SupabaseTrafficReportRepository } from './modules/traffic/infrastructure/repositories/SupabaseTrafficReportRepository.js';
import { CreateTrafficReportUseCase } from './modules/traffic/application/use-cases/CreateTrafficReportUseCase.js';
import { ListTrafficReportsUseCase } from './modules/traffic/application/use-cases/ListTrafficReportsUseCase.js';
import { UpdateRoadClearanceUseCase } from './modules/traffic/application/use-cases/UpdateRoadClearanceUseCase.js';
import { TrafficController } from './modules/traffic/presentation/TrafficController.js';
import { AnalyzeTrafficImageUseCase } from './modules/traffic/application/use-cases/AnalyzeTrafficImageUseCase.js';
import { GeminiTrafficImageAnalyzer } from './modules/traffic/infrastructure/providers/GeminiTrafficImageAnalyzer.js';
import { SupabaseTrafficImageAnalysisQuota } from './modules/traffic/infrastructure/repositories/SupabaseTrafficImageAnalysisQuota.js';
import { SupabaseTrafficSignRepository } from './modules/traffic-signs/SupabaseTrafficSignRepository.js';
import { VietmapPlaceSearchProvider } from './modules/places/infrastructure/providers/VietmapPlaceSearchProvider.js';
import { SearchPlacesUseCase } from './modules/places/application/use-cases/SearchPlacesUseCase.js';
import { ReverseGeocodeUseCase } from './modules/places/application/use-cases/ReverseGeocodeUseCase.js';
import { PlaceSearchController } from './modules/places/presentation/PlaceSearchController.js';
import { VietmapPoiSearchProvider } from './modules/places/infrastructure/providers/VietmapPoiSearchProvider.js';
import { CachedPoiSearchProvider } from './modules/places/infrastructure/providers/CachedPoiSearchProvider.js';
import { SearchPoisAlongRouteUseCase } from './modules/places/application/use-cases/SearchPoisAlongRouteUseCase.js';
import { SearchPoisNearbyUseCase } from './modules/places/application/use-cases/SearchPoisNearbyUseCase.js';
import { FileEvStationDirectory } from './modules/places/infrastructure/ev/FileEvStationDirectory.js';
import { PoiSearchController } from './modules/places/presentation/PoiSearchController.js';
import { VietmapRouteProvider } from './modules/navigation/infrastructure/providers/VietmapRouteProvider.js';
import { CalculateRouteUseCase } from './modules/navigation/application/use-cases/CalculateRouteUseCase.js';
import { RouteComparisonController } from './modules/navigation/presentation/RouteComparisonController.js';
import { CompareRoutesUseCase } from './modules/navigation/application/use-cases/CompareRoutesUseCase.js';
import { SupabaseUserFeatureQuota } from './shared/supabase/SupabaseUserFeatureQuota.js';
import { SignedRouteComparison } from './modules/navigation/infrastructure/comparison/SignedRouteComparison.js';
import { GenerativeRoutePreferenceProvider } from './modules/navigation/infrastructure/comparison/GenerativeRoutePreferenceProvider.js';
import { RouteController } from './modules/navigation/presentation/RouteController.js';
import { RerouteUseCase } from './modules/navigation/application/use-cases/RerouteUseCase.js';
import { RerouteController } from './modules/navigation/presentation/RerouteController.js';
import { OsmFileGraphSource } from './modules/navigation/infrastructure/osm/OsmFileGraphSource.js';
import { DijkstraSolver } from './modules/navigation/domain/algorithms/DijkstraSolver.js';
import { AStarSolver } from './modules/navigation/domain/algorithms/AStarSolver.js';
import { FindPathUseCase } from './modules/navigation/application/use-cases/FindPathUseCase.js';
import { GetRoadGraphInfoUseCase } from './modules/navigation/application/use-cases/GetRoadGraphInfoUseCase.js';
import { PathfindingController } from './modules/navigation/presentation/PathfindingController.js';
import { env, supabaseSecretKey, webPushConfigured } from './config/env.js';
import { WebPushTrafficAlertNotifier } from './modules/traffic/infrastructure/notifications/WebPushTrafficAlertNotifier.js';
import { NoopTrafficAlertNotifier } from './modules/traffic/application/ports/TrafficAlertNotifier.js';
import { perMinuteRateLimit } from './shared/http/RateLimiter.js';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

/** Thư mục gốc của apps/api (file này nằm trong src/ khi dev hoặc dist/ khi build). */
const apiRoot = fileURLToPath(new URL('..', import.meta.url));
/** Composition root – chỉ nơi này biết class implementation cụ thể. */
export function createContainer() {
  const trafficRepository = new SupabaseTrafficReportRepository();
  // Web Push cho xe đang đi trên tuyến có sự cố; chưa cấu hình thì chỉ còn cảnh báo Realtime trong app.
  const trafficAlertNotifier =
    webPushConfigured &&
    env.SUPABASE_URL &&
    supabaseSecretKey &&
    env.WEB_PUSH_PUBLIC_KEY &&
    env.WEB_PUSH_PRIVATE_KEY
      ? new WebPushTrafficAlertNotifier({
          supabaseUrl: env.SUPABASE_URL,
          supabaseSecretKey,
          publicKey: env.WEB_PUSH_PUBLIC_KEY,
          privateKey: env.WEB_PUSH_PRIVATE_KEY,
          subject: env.WEB_PUSH_SUBJECT,
        })
      : new NoopTrafficAlertNotifier();
  const trafficController = new TrafficController(
    new CreateTrafficReportUseCase(trafficRepository, trafficAlertNotifier),
    new ListTrafficReportsUseCase(trafficRepository),
    new UpdateRoadClearanceUseCase(trafficRepository),
    // Hạn mức theo người dùng (RPC consume_traffic_image_quota, migration 0005: 10 lượt/giờ),
    // đếm nguyên tử trong Postgres nên đúng trên nhiều instance. Chỉ áp dụng khi Gemini thực sự bật.
    new AnalyzeTrafficImageUseCase(
      new GeminiTrafficImageAnalyzer(env.GEMINI_API_KEY, env.GEMINI_MODEL, env.GEMINI_TRAFFIC_AI_ENABLED),
      new SupabaseTrafficImageAnalysisQuota(),
      env.GEMINI_TRAFFIC_AI_ENABLED && Boolean(env.GEMINI_API_KEY),
    ),
  );
  const placeProvider = new VietmapPlaceSearchProvider(env.VIETMAP_API_KEY);
  const placeSearchController = new PlaceSearchController(
    new SearchPlacesUseCase(placeProvider),
    new ReverseGeocodeUseCase(placeProvider),
    placeProvider,
  );
  const poiProvider = new CachedPoiSearchProvider(new VietmapPoiSearchProvider(env.VIETMAP_API_KEY));
  // Trạm sạc nhập sẵn (npm run ev:import); chưa có file thì mục "Sạc EV" vẫn tìm qua VietMap.
  const evStations = new FileEvStationDirectory(resolve(apiRoot, 'data/ev/stations.json'));
  const poiSearchController = new PoiSearchController(
    new SearchPoisAlongRouteUseCase(poiProvider, evStations),
    new SearchPoisNearbyUseCase(poiProvider, evStations),
  );
  const routeProvider = new VietmapRouteProvider(env.VIETMAP_API_KEY);
  // Tối ưu nhiều điểm: Held–Karp (chính xác, mặc định) hoặc NN + 2-opt (gần đúng, để so sánh).
  const optimizationController = new OptimizationController(
    new OptimizeRouteUseCase(new VietmapMatrixProvider(env.VIETMAP_API_KEY), routeProvider, {
      exact: new ExactTourStrategy(),
      heuristic: new TwoOptStrategy(),
    }),
  );
  const signingKey = env.ROUTE_COMPARISON_SECRET ?? env.VIETMAP_API_KEY;
  const comparisonModel = env.ROUTE_EXPLANATION_MODEL;
  let preferenceProvider: GenerativeRoutePreferenceProvider | undefined;
  if (comparisonModel && env.ROUTE_EXPLANATION_PROVIDER === 'gemini' && env.GEMINI_API_KEY) {
    preferenceProvider = new GenerativeRoutePreferenceProvider({
      model: comparisonModel,
      apiKey: env.GEMINI_API_KEY,
    });
  }
  const compareRoutes = new CompareRoutesUseCase(
    signingKey ? new SignedRouteComparison(signingKey) : undefined,
    preferenceProvider,
    new SupabaseUserFeatureQuota(),
  );
  const routeComparisonController = new RouteComparisonController(compareRoutes);
  const routeController = new RouteController(new CalculateRouteUseCase(routeProvider), compareRoutes);
  // Dynamic Rerouting: dùng tuyến thay thế của VietMap / điểm vòng để tránh sự cố.
  const rerouteController = new RerouteController(new RerouteUseCase(routeProvider));
  const stopPlaces = new VietmapStopPlaceProvider(poiProvider);
  const stopParser = new AiStopIntentParser({
    provider: env.STOP_AI_PROVIDER,
    model: env.STOP_AI_MODEL,
    apiKey: env.GEMINI_API_KEY,
  });
  const findRouteStops = new FindRouteStopsUseCase(routeProvider, stopPlaces, stopParser);
  const explorePlaces = new ExplorePlacesUseCase(stopParser, stopPlaces, findRouteStops);
  const stopAiConfigured = Boolean(
    env.STOP_AI_MODEL && env.STOP_AI_PROVIDER === 'gemini' && env.GEMINI_API_KEY,
  );
  const routeStopsController = new RouteStopsController(findRouteStops, explorePlaces, stopAiConfigured);

  // Thuật toán tự cài đặt: đồ thị OSM nạp từ file một lần, dùng chung cho mọi request.
  const roadGraphSource = new OsmFileGraphSource(resolve(apiRoot, env.OSM_GRAPH_FILE));
  const pathfindingController = new PathfindingController(
    new FindPathUseCase(roadGraphSource, { dijkstra: new DijkstraSolver(), astar: new AStarSolver() }),
    new GetRoadGraphInfoUseCase(roadGraphSource),
  );
  // Chặn lạm dụng quota VietMap tính phí: giới hạn theo IP, chạy trước controller/validation.
  const rateLimits = {
    poi: perMinuteRateLimit(env.RATE_LIMIT_POI_PER_MIN),
    routes: perMinuteRateLimit(env.RATE_LIMIT_ROUTES_PER_MIN),
    routeComparison: perMinuteRateLimit(15),
    trafficSigns: perMinuteRateLimit(60),
    places: perMinuteRateLimit(env.RATE_LIMIT_PLACES_PER_MIN),
    optimize: perMinuteRateLimit(env.RATE_LIMIT_OPTIMIZE_PER_MIN),
  };
  return {
    rateLimits,
    trafficSignRepository: new SupabaseTrafficSignRepository(),
    optimizationController,
    trafficController,
    placeSearchController,
    poiSearchController,
    routeController,
    routeComparisonController,
    rerouteController,
    findRouteStops,
    explorePlaces,
    routeStopsController,
    pathfindingController,
  };
}
