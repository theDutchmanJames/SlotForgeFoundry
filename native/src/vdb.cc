// OpenVDB in Foundry's native add-on: a whole part reshaped through its distance field. A triangle mesh goes in
// (positions, 3 floats a vertex, and triangles, 3 indices each), a sparse grid of distances to its surface is
// made at the given voxel size (mm), the grid is worked on, and the surface comes out as a new closed mesh,
// outward-facing. src/native/manifold.ts turns it into a Manifold solid.
//
//   vdbOffset(pos, tri, voxel, distance)      grown (distance > 0) or shrunk all round
//   vdbRound(pos, tri, voxel, radius, mode)   outside edges rounded ('outside'), inside corners filled
//                                             ('inside'), or both, to the radius
//   vdbSmooth(pos, tri, voxel, iterations)    smoothed by mean curvature
//   vdbRebuild(pos, tri, voxel, gap, caps)    a mesh that need not be closed or clean, made one closed body,
//                                             gaps and slots narrower than gap (mm) closed; caps (triangles
//                                             over its openings) only reach the distances across them
#include <napi.h>

#include <cmath>
#include <mutex>
#include <string>
#include <vector>

#include <openvdb/openvdb.h>
#include <unordered_map>

#include <tbb/parallel_for.h>

#include <openvdb/tools/Interpolation.h>
#include <openvdb/tools/LevelSetFilter.h>
#include <openvdb/tools/LevelSetRebuild.h>
#include <openvdb/tools/MeshToVolume.h>
#include <openvdb/tools/SignedFloodFill.h>
#include <openvdb/tools/VolumeToMesh.h>
#include <openvdb/tree/LeafManager.h>

#include "winding.h"

namespace {

using Grid = openvdb::FloatGrid;

void Ready() {
  static std::once_flag once;
  std::call_once(once, [] { openvdb::initialize(); });
}

double Num(const Napi::Value& v, double fallback = 0) { return v.IsNumber() ? v.As<Napi::Number>().DoubleValue() : fallback; }

struct Input {
  std::vector<openvdb::Vec3s> points;
  std::vector<openvdb::Vec3I> triangles;
  double size = 0;  // the longest side of its box, mm
};

Input InputOf(const Napi::CallbackInfo& info) {
  Napi::Float32Array pos = info[0].As<Napi::Float32Array>();
  Napi::Uint32Array tri = info[1].As<Napi::Uint32Array>();
  Input in;
  const size_t nv = pos.ElementLength() / 3, nt = tri.ElementLength() / 3;
  if (!nv || !nt) throw Napi::Error::New(info.Env(), "There is no surface to work on.");
  in.points.resize(nv);
  float lo[3] = {INFINITY, INFINITY, INFINITY}, hi[3] = {-INFINITY, -INFINITY, -INFINITY};
  for (size_t v = 0; v < nv; v++) {
    in.points[v] = openvdb::Vec3s(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]);
    for (int c = 0; c < 3; c++) {
      lo[c] = std::min(lo[c], pos[3 * v + c]);
      hi[c] = std::max(hi[c], pos[3 * v + c]);
    }
  }
  in.size = std::max({hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]});
  in.triangles.resize(nt);
  for (size_t t = 0; t < nt; t++) {
    const uint32_t a = tri[3 * t], b = tri[3 * t + 1], c = tri[3 * t + 2];
    if (a >= nv || b >= nv || c >= nv) throw Napi::Error::New(info.Env(), "A triangle points past the vertices.");
    in.triangles[t] = openvdb::Vec3I(a, b, c);
  }
  return in;
}

// The voxel size: given, and not so fine against the part that the grid would be huge.
double VoxelOf(const Napi::CallbackInfo& info, const Input& in, int at) {
  const double voxel = Num(info[at]);
  if (!(voxel > 0)) throw Napi::Error::New(info.Env(), "Choose a detail size above 0 mm.");
  if (voxel < in.size / 4000)
    throw Napi::Error::New(info.Env(), "This detail is too fine for a part this size. Choose a detail of " +
                                           std::to_string(std::ceil(in.size / 4000 * 1000) / 1000) + " mm or more.");
  return voxel;
}

// The signed distance field near the surface, `band` voxels deep on either side.
Grid::Ptr LevelSetOf(const Input& in, double voxel, double band) {
  Ready();
  auto xform = openvdb::math::Transform::createLinearTransform(voxel);
  return openvdb::tools::meshToLevelSet<Grid>(*xform, in.points, in.triangles, static_cast<float>(band));
}

// A triangle mesh: its corners and its triangles, three corner numbers each.
struct Surface {
  std::vector<openvdb::Vec3s> pts;
  std::vector<uint32_t> idx;
};

// The surface where the field is `iso`, facing outward.
Surface SurfaceOf(const Grid& grid, double iso) {
  std::vector<openvdb::Vec3s> pts;
  std::vector<openvdb::Vec3I> tris;
  std::vector<openvdb::Vec4I> quads;
  openvdb::tools::volumeToMesh(grid, pts, tris, quads, iso, 0.0);
  std::vector<uint32_t> idx;
  idx.reserve(tris.size() * 3 + quads.size() * 6);
  const auto d2 = [&](uint32_t a, uint32_t b) { return (pts[a] - pts[b]).lengthSqr(); };
  // Each quad split along its shorter diagonal.
  for (const auto& q : quads) {
    if (d2(q[0], q[2]) <= d2(q[1], q[3])) idx.insert(idx.end(), {q[0], q[1], q[2], q[0], q[2], q[3]});
    else idx.insert(idx.end(), {q[0], q[1], q[3], q[1], q[2], q[3]});
  }
  for (const auto& t : tris) idx.insert(idx.end(), {t[0], t[1], t[2]});
  // OpenVDB's winding faces inward for a level set: turned so the volume is positive.
  double volume = 0;
  for (size_t f = 0; f < idx.size(); f += 3) {
    const auto &a = pts[idx[f]], &b = pts[idx[f + 1]], &c = pts[idx[f + 2]];
    volume += a.dot(b.cross(c));
  }
  if (volume < 0)
    for (size_t f = 0; f < idx.size(); f += 3) std::swap(idx[f + 1], idx[f + 2]);
  return {std::move(pts), std::move(idx)};
}

// A surface for the page: { vertProperties, triVerts }.
Napi::Object NapiOf(Napi::Env env, const Surface& s) {
  const auto& pts = s.pts;
  const auto& idx = s.idx;
  Napi::Float32Array outPos = Napi::Float32Array::New(env, pts.size() * 3);
  for (size_t v = 0; v < pts.size(); v++)
    for (int c = 0; c < 3; c++) outPos[3 * v + c] = pts[v][c];
  Napi::Uint32Array outTri = Napi::Uint32Array::New(env, idx.size());
  for (size_t k = 0; k < idx.size(); k++) outTri[k] = idx[k];
  Napi::Object out = Napi::Object::New(env);
  out.Set("vertProperties", outPos);
  out.Set("triVerts", outTri);
  return out;
}

Napi::Object MeshOf(Napi::Env env, const Grid& grid, double iso) { return NapiOf(env, SurfaceOf(grid, iso)); }

// The closest point to p on the triangle a, b, c (Ericson, Real-Time Collision Detection, 5.1.5).
openvdb::Vec3d ClosestOnTriangle(const openvdb::Vec3d& p, const openvdb::Vec3d& a, const openvdb::Vec3d& b, const openvdb::Vec3d& c) {
  const openvdb::Vec3d ab = b - a, ac = c - a, ap = p - a;
  const double d1 = ab.dot(ap), d2 = ac.dot(ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const openvdb::Vec3d bp = p - b;
  const double d3 = ab.dot(bp), d4 = ac.dot(bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const double vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return a + ab * (d1 / (d1 - d3));
  const openvdb::Vec3d cp = p - c;
  const double d5 = ab.dot(cp), d6 = ac.dot(cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const double vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return a + ac * (d2 / (d2 - d6));
  const double va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) return b + (c - b) * ((d4 - d3) / ((d4 - d3) + (d5 - d6)));
  const double den = 1 / (va + vb + vc);
  return a + ab * (vb * den) + ac * (vc * den);
}

// The corners of a rebuilt surface put back on the original surface where it is within a voxel, so edges and
// detail the voxels rounded off come back (as Anvil's Rebuild does). A corner whose move would turn a triangle
// over or squash it flat stays where it was.
void SnapToOriginal(Surface& out, const Input& in, double voxel, double reach) {
  // The original triangles, by the voxel-sized cells their boxes touch.
  const double cell = voxel;
  std::unordered_map<uint64_t, std::vector<uint32_t>> cells;
  const auto key = [](int64_t x, int64_t y, int64_t z) {
    return (uint64_t(x & 0x1FFFFF) << 42) | (uint64_t(y & 0x1FFFFF) << 21) | uint64_t(z & 0x1FFFFF);
  };
  for (uint32_t f = 0; f < in.triangles.size(); f++) {
    openvdb::Vec3d lo(INFINITY), hi(-INFINITY);
    for (int k = 0; k < 3; k++)
      for (int c = 0; c < 3; c++) {
        lo[c] = std::min(lo[c], double(in.points[in.triangles[f][k]][c]));
        hi[c] = std::max(hi[c], double(in.points[in.triangles[f][k]][c]));
      }
    for (int64_t x = int64_t(std::floor(lo[0] / cell)); x <= int64_t(std::floor(hi[0] / cell)); x++)
      for (int64_t y = int64_t(std::floor(lo[1] / cell)); y <= int64_t(std::floor(hi[1] / cell)); y++)
        for (int64_t z = int64_t(std::floor(lo[2] / cell)); z <= int64_t(std::floor(hi[2] / cell)); z++) cells[key(x, y, z)].push_back(f);
  }
  const std::vector<openvdb::Vec3s> before = out.pts;
  std::vector<uint8_t> moved(out.pts.size(), 0);
  tbb::parallel_for(size_t(0), out.pts.size(), [&](size_t v) {
    const openvdb::Vec3d p(out.pts[v]);
    const int64_t x0 = int64_t(std::floor(p[0] / cell)), y0 = int64_t(std::floor(p[1] / cell)), z0 = int64_t(std::floor(p[2] / cell));
    double best = reach * reach;
    openvdb::Vec3d to;
    bool found = false;
    for (int64_t x = x0 - 1; x <= x0 + 1; x++)
      for (int64_t y = y0 - 1; y <= y0 + 1; y++)
        for (int64_t z = z0 - 1; z <= z0 + 1; z++) {
          const auto it = cells.find(key(x, y, z));
          if (it == cells.end()) continue;
          for (const uint32_t f : it->second) {
            const auto& t = in.triangles[f];
            const openvdb::Vec3d q = ClosestOnTriangle(p, openvdb::Vec3d(in.points[t[0]]), openvdb::Vec3d(in.points[t[1]]), openvdb::Vec3d(in.points[t[2]]));
            const double d = (q - p).lengthSqr();
            if (d < best) best = d, to = q, found = true;
          }
        }
    if (found) out.pts[v] = openvdb::Vec3s(to), moved[v] = 1;
  });
  const auto normal = [](const std::vector<openvdb::Vec3s>& pts, const uint32_t* t) {
    return openvdb::Vec3d((pts[t[1]] - pts[t[0]]).cross(pts[t[2]] - pts[t[0]]));
  };
  for (int round = 0; round < 8; round++) {
    int back = 0;
    for (size_t f = 0; f < out.idx.size(); f += 3) {
      const uint32_t* t = &out.idx[f];
      const openvdb::Vec3d n0 = normal(before, t), n1 = normal(out.pts, t);
      if (n1.dot(n0) > 0 && n1.length() > n0.length() * 0.02) continue;
      for (int k = 0; k < 3; k++)
        if (moved[t[k]]) moved[t[k]] = 0, out.pts[t[k]] = before[t[k]], back++;
    }
    if (!back) break;
  }
}

Napi::Value Offset(const Napi::CallbackInfo& info) {
  const Input in = InputOf(info);
  const double voxel = VoxelOf(info, in, 2), distance = Num(info[3]);
  auto grid = LevelSetOf(in, voxel, std::abs(distance) / voxel + 3);
  // The field holds world distances: the surface `distance` out is where it reads `distance`.
  return MeshOf(info.Env(), *grid, distance);
}

Napi::Value Round(const Napi::CallbackInfo& info) {
  const Input in = InputOf(info);
  const double voxel = VoxelOf(info, in, 2), radius = Num(info[3]);
  const std::string mode = info[4].IsString() ? info[4].As<Napi::String>().Utf8Value() : "both";
  if (!(radius > 0)) throw Napi::Error::New(info.Env(), "Choose a radius above 0 mm.");
  const float band = static_cast<float>(radius / voxel + 3);
  auto grid = LevelSetOf(in, voxel, band);
  // Outside edges: in by the radius, then out again (an opening). Inside corners: out, then in (a closing).
  const auto step = [&](double first) {
    grid = openvdb::tools::levelSetRebuild(*grid, static_cast<float>(first), band);
    grid = openvdb::tools::levelSetRebuild(*grid, static_cast<float>(-first), band);
  };
  // (Negative is inside the field: the surface at -r is the part shrunk by r.)
  if (mode == "outside" || mode == "both") step(-radius);
  if (mode == "inside" || mode == "both") step(radius);
  // snap: corners within half a voxel of the original put back on it, so its flat faces stay exactly where they
  // were (the rounds, further off, stay as they are).
  Surface out = SurfaceOf(*grid, 0);
  if (info[5].IsBoolean() && info[5].As<Napi::Boolean>().Value()) SnapToOriginal(out, in, voxel, voxel / 2);
  return NapiOf(info.Env(), out);
}

Napi::Value Smooth(const Napi::CallbackInfo& info) {
  const Input in = InputOf(info);
  const double voxel = VoxelOf(info, in, 2);
  const int iterations = static_cast<int>(Num(info[3], 3));
  if (iterations < 1 || iterations > 100) throw Napi::Error::New(info.Env(), "Smooth between 1 and 100 times.");
  auto grid = LevelSetOf(in, voxel, 3);
  openvdb::tools::LevelSetFilter<Grid> filter(*grid);
  for (int k = 0; k < iterations; k++) filter.meanCurvature();
  return MeshOf(info.Env(), *grid, 0);
}

// Inside or outside by the winding number (as Anvil's Rebuild decides it), not by filling in from outside:
// a hole, a crack or a doubled part barely sways it, where a fill would leak through the hole.
// Arguments: positions, triangles, voxel, gap, caps, thin (keep every part at least this thick, mm; 0: off),
// snap (put the corners back on the original surface).
Napi::Value Rebuild(const Napi::CallbackInfo& info) {
  const Input in = InputOf(info);
  const double voxel = VoxelOf(info, in, 2), gap = Num(info[3]), thin = Num(info[5], 0);
  const bool snap = info[6].IsBoolean() && info[6].As<Napi::Boolean>().Value();
  if (!(gap >= 0)) throw Napi::Error::New(info.Env(), "Choose a gap of 0 mm or more.");
  if (!(thin >= 0)) throw Napi::Error::New(info.Env(), "Choose a least thickness of 0 mm or more.");
  // Deep enough for the gap to close within it, and for the least thickness.
  const float band = static_cast<float>(std::max(3.0, std::max(gap / 2, thin) / voxel + 3));
  Ready();
  auto xform = openvdb::math::Transform::createLinearTransform(voxel);
  // The distance to the surface near it, without a side yet: to the openings' caps too, so the field reaches
  // across a hole (inside and outside there are still the winding number's, of the mesh alone).
  std::vector<openvdb::Vec3I> reach = in.triangles;
  if (info[4].IsTypedArray()) {
    Napi::Uint32Array caps = info[4].As<Napi::Uint32Array>();
    for (size_t k = 0; k + 2 < caps.ElementLength(); k += 3) {
      if (caps[k] >= in.points.size() || caps[k + 1] >= in.points.size() || caps[k + 2] >= in.points.size())
        throw Napi::Error::New(info.Env(), "A cap triangle points past the vertices.");
      reach.emplace_back(caps[k], caps[k + 1], caps[k + 2]);
    }
  }
  Grid::Ptr grid = openvdb::tools::meshToUnsignedDistanceField<Grid>(*xform, in.points, reach, {}, band);
  std::vector<float> pos;
  std::vector<uint32_t> idx;
  pos.reserve(in.points.size() * 3);
  for (const auto& p : in.points) pos.insert(pos.end(), {p.x(), p.y(), p.z()});
  idx.reserve(in.triangles.size() * 3);
  for (const auto& t : in.triangles) idx.insert(idx.end(), {t[0], t[1], t[2]});
  const foundry::WindingNumber wind(pos, idx);
  const float tiny = static_cast<float>(voxel * 1e-4);
  openvdb::tree::LeafManager<openvdb::FloatTree> leaves(grid->tree());
  leaves.foreach([&](openvdb::FloatTree::LeafNodeType& leaf, size_t) {
    for (auto it = leaf.beginValueOn(); it; ++it) {
      const openvdb::Vec3d w = xform->indexToWorld(it.getCoord());
      if (wind.at({w.x(), w.y(), w.z()}) > 0.5) it.setValue(-std::max(*it, tiny));
    }
  });
  grid->setGridClass(openvdb::GRID_LEVEL_SET);
  openvdb::tools::signedFloodFill(grid->tree());
  // Made a true distance field again around its new surface, so the surface taken from it is closed and clean.
  grid = openvdb::tools::levelSetRebuild(*grid, 0.0f, band);
  // Thin parts: everything within half the least thickness of the original surface is inside too, so a sheet
  // thinner than the voxels (which would have no voxel inside it, and go) is kept, at least that thick.
  if (thin > 0) {
    const Grid::Ptr close = openvdb::tools::meshToUnsignedDistanceField<Grid>(*xform, in.points, in.triangles, {}, band);
    const float r = static_cast<float>(thin / 2);
    auto acc = grid->getAccessor();
    for (auto it = close->cbeginValueOn(); it; ++it)
      if (*it - r < acc.getValue(it.getCoord())) acc.setValue(it.getCoord(), *it - r);
    grid = openvdb::tools::levelSetRebuild(*grid, 0.0f, band);
  }
  // Gaps closed: grown by half the gap, then shrunk back (as Anvil's Rebuild closes them).
  if (gap > 0) {
    openvdb::tools::LevelSetFilter<Grid> filter(*grid);
    filter.offset(static_cast<float>(-gap / 2));
    filter.offset(static_cast<float>(gap / 2));
  }
  Surface out = SurfaceOf(*grid, 0);
  if (snap) SnapToOriginal(out, in, voxel, voxel);
  return NapiOf(info.Env(), out);
}

// A surface with no inside (a single sheet, a scanned shell, an open model) given a wall: everything within half
// the thickness of it, either side, as one closed solid. Its open edges come out rounded.
Napi::Value Thicken(const Napi::CallbackInfo& info) {
  const Input in = InputOf(info);
  const double voxel = VoxelOf(info, in, 2), thickness = Num(info[3]);
  if (!(thickness > 0)) throw Napi::Error::New(info.Env(), "Choose a wall thickness above 0 mm.");
  Ready();
  auto xform = openvdb::math::Transform::createLinearTransform(voxel);
  const float band = static_cast<float>(thickness / 2 / voxel + 3);
  Grid::Ptr grid = openvdb::tools::meshToUnsignedDistanceField<Grid>(*xform, in.points, in.triangles, {}, band);
  // The field holds world distances: the wall's outside is where it reads half the thickness.
  return MeshOf(info.Env(), *grid, thickness / 2);
}

// The brush's Smooth by the part's shape: the distance field smoothed by mean curvature only around the corners
// that move, then each of them moved straight onto the smoothed surface (and strength of the way there). The
// rest of the mesh is not touched, and no corner slides along the surface, so triangles keep their shape
// whatever the mesh is like (a scan's uneven triangles, a fine area beside a coarse one).
// Arguments: positions, triangles, voxel, iterations, strength, the corners that move. Answers new positions.
Napi::Value SmoothRegion(const Napi::CallbackInfo& info) {
  const Input in = InputOf(info);
  const double voxel = VoxelOf(info, in, 2), strength = Num(info[4], 1);
  const int iterations = static_cast<int>(Num(info[3], 3));
  if (iterations < 1 || iterations > 25) throw Napi::Error::New(info.Env(), "Choose 1–25 smoothing passes.");
  if (!(strength > 0 && strength <= 1)) throw Napi::Error::New(info.Env(), "Choose a strength above 0 and up to 1.");
  if (!info[5].IsTypedArray() || info[5].As<Napi::TypedArray>().TypedArrayType() != napi_uint32_array)
    throw Napi::TypeError::New(info.Env(), "The corners that move are a Uint32Array.");
  const Napi::Uint32Array moving = info[5].As<Napi::Uint32Array>();
  for (size_t k = 0; k < moving.ElementLength(); k++)
    if (moving[k] >= in.points.size()) throw Napi::Error::New(info.Env(), "A corner to move is past the vertices.");
  // Deep enough for the passes, each of which moves the surface up to about a voxel.
  auto grid = LevelSetOf(in, voxel, iterations + 3);
  // Smoothed only within a few voxels of the corners that move.
  Grid mask(0.0f);
  mask.setTransform(grid->transform().copy());
  {
    auto acc = mask.getAccessor();
    const int reach = 3;
    for (size_t k = 0; k < moving.ElementLength(); k++) {
      const openvdb::Coord c = grid->transform().worldToIndexCellCentered(openvdb::Vec3d(in.points[moving[k]]));
      for (int x = -reach; x <= reach; x++)
        for (int y = -reach; y <= reach; y++)
          for (int z = -reach; z <= reach; z++) acc.setValue(c.offsetBy(x, y, z), 1.0f);
    }
  }
  {
    openvdb::tools::LevelSetFilter<Grid, Grid> filter(*grid);
    for (int k = 0; k < iterations; k++) filter.meanCurvature(&mask);
  }
  // Each corner onto the smoothed surface: a few Newton steps along the field's slope.
  const openvdb::tools::GridSampler<Grid, openvdb::tools::BoxSampler> field(*grid);
  const auto at = [&](const openvdb::Vec3d& p) { return field.wsSample(p); };
  Napi::Float32Array out = Napi::Float32Array::New(info.Env(), in.points.size() * 3);
  for (size_t v = 0; v < in.points.size(); v++)
    for (int c = 0; c < 3; c++) out[3 * v + c] = in.points[v][c];
  const double h = voxel / 2, limit = (iterations + 2) * voxel;
  for (size_t k = 0; k < moving.ElementLength(); k++) {
    const openvdb::Vec3d start(in.points[moving[k]]);
    openvdb::Vec3d q = start;
    for (int step = 0; step < 4; step++) {
      const double d = at(q);
      const openvdb::Vec3d g((at(q + openvdb::Vec3d(h, 0, 0)) - at(q - openvdb::Vec3d(h, 0, 0))) / (2 * h),
                             (at(q + openvdb::Vec3d(0, h, 0)) - at(q - openvdb::Vec3d(0, h, 0))) / (2 * h),
                             (at(q + openvdb::Vec3d(0, 0, h)) - at(q - openvdb::Vec3d(0, 0, h))) / (2 * h));
      const double g2 = g.lengthSqr();
      if (!(g2 > 1e-12)) break;
      q -= g * (d / g2);
    }
    // A corner the field cannot place (outside its band) stays where it was.
    if (!((q - start).length() <= limit)) continue;
    const openvdb::Vec3d p = start + (q - start) * strength;
    for (int c = 0; c < 3; c++) out[3 * moving[k] + c] = static_cast<float>(p[c]);
  }
  return out;
}

}  // namespace

void InitVdb(Napi::Env env, Napi::Object exports) {
  exports.Set("vdbSmoothRegion", Napi::Function::New(env, SmoothRegion, "vdbSmoothRegion"));
  exports.Set("vdbThicken", Napi::Function::New(env, Thicken, "vdbThicken"));
  exports.Set("vdbOffset", Napi::Function::New(env, Offset, "vdbOffset"));
  exports.Set("vdbRound", Napi::Function::New(env, Round, "vdbRound"));
  exports.Set("vdbSmooth", Napi::Function::New(env, Smooth, "vdbSmooth"));
  exports.Set("vdbRebuild", Napi::Function::New(env, Rebuild, "vdbRebuild"));
}
