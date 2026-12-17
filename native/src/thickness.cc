// Wall thickness of every triangle of a surface, for the Wall thickness view, on every core: from the
// triangle's middle straight into the part to the far side of the wall, as SlotForge Anvil looks through a wall
// (engine/src/wallthick.cpp):
// - the far side is the first surface facing the way the ray goes (where it leaves the material); a surface
//   facing back is a fold of the same side and is looked through;
// - where inner walls meet in the middle of a solid part, the ray looks through the meeting point.
// A triangle rather than a corner: a flat part has few corners, each on several faces, and a corner's ray runs
// along a wall rather than across it (a 3 mm wall's corner reads its length); a triangle's middle sees its own
// face's wall.
#include <napi.h>

#include <algorithm>
#include <cmath>
#include <vector>

#include <tbb/parallel_for.h>

#include "rays.h"

namespace foundry {
namespace {

constexpr double kMeeting = 0.06;  // two inner walls closer than this (mm) have met in the middle of a solid part

Napi::Value WallThickness(const Napi::CallbackInfo& info) {
  const Napi::Env env = info.Env();
  if (!info[0].IsTypedArray() || !info[1].IsTypedArray() || info[0].As<Napi::TypedArray>().TypedArrayType() != napi_float32_array ||
      info[1].As<Napi::TypedArray>().TypedArrayType() != napi_uint32_array)
    throw Napi::TypeError::New(env, "wallThickness(positions: Float32Array, indices: Uint32Array)");
  const Napi::Float32Array pa = info[0].As<Napi::Float32Array>();
  const Napi::Uint32Array ia = info[1].As<Napi::Uint32Array>();
  const std::vector<float> P(pa.Data(), pa.Data() + pa.ElementLength());
  const std::vector<uint32_t> T(ia.Data(), ia.Data() + ia.ElementLength());
  const size_t V = P.size() / 3, F = T.size() / 3;
  for (const uint32_t i : T)
    if (i >= V) throw Napi::Error::New(env, "A triangle points past the vertices.");
  double lo[3] = {INFINITY, INFINITY, INFINITY}, hi[3] = {-INFINITY, -INFINITY, -INFINITY};
  for (size_t v = 0; v < V; ++v)
    for (int c = 0; c < 3; ++c) lo[c] = std::min(lo[c], double(P[v * 3 + c])), hi[c] = std::max(hi[c], double(P[v * 3 + c]));
  // Each triangle's unit facing (none where it has no area) and middle.
  std::vector<Vec3> fn(F, Vec3{0, 0, 0}), mid(F);
  for (size_t f = 0; f < F; ++f) {
    const float* a = &P[size_t(T[f * 3]) * 3];
    const float* b = &P[size_t(T[f * 3 + 1]) * 3];
    const float* c = &P[size_t(T[f * 3 + 2]) * 3];
    const double u[3] = {double(b[0]) - a[0], double(b[1]) - a[1], double(b[2]) - a[2]};
    const double w[3] = {double(c[0]) - a[0], double(c[1]) - a[1], double(c[2]) - a[2]};
    const double n[3] = {u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]};
    const double l = std::sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
    if (l > 0) fn[f] = {n[0] / l, n[1] / l, n[2] / l};
    for (int k = 0; k < 3; ++k) mid[f][k] = (double(a[k]) + b[k] + c[k]) / 3;
  }
  const RayCaster cast(P, T);
  const double diagonal = std::sqrt((hi[0] - lo[0]) * (hi[0] - lo[0]) + (hi[1] - lo[1]) * (hi[1] - lo[1]) + (hi[2] - lo[2]) * (hi[2] - lo[2]));
  const double eps = diagonal * 1e-5;
  const auto dot = [](const Vec3& a, const Vec3& b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; };
  // A hit, and whether its surface faces the way the ray goes.
  struct Seen {
    double t;
    bool leaves;
  };
  const auto look = [&](const Vec3& q, const Vec3& d, Seen& s) {
    const RayCaster::Hit h = cast.firstHit(q, d);
    if (h.face < 0 || !std::isfinite(h.t)) return false;
    s = {h.t, dot(fn[h.face], d) > 0};
    return true;
  };
  const auto through = [&](const Vec3& p, const Vec3& d) {
    Vec3 q{p[0] + d[0] * eps, p[1] + d[1] * eps, p[2] + d[2] * eps};
    double total = eps;
    const auto step = [&](double t) {
      total += t + eps;
      for (int c = 0; c < 3; ++c) q[c] += d[c] * (t + eps);
    };
    for (int i = 0; i < 8; ++i) {
      Seen hit;
      if (!look(q, d, hit)) return i ? total : double(INFINITY);
      step(hit.t);
      if (!hit.leaves) continue;
      Seen behind;
      if (!look(q, d, behind)) return total;
      if (behind.t > kMeeting && !behind.leaves) return total;
      if (behind.leaves && behind.t > 4) return total;
      step(behind.t);
      if (behind.leaves) {
        Seen next;
        if (!look(q, d, next) || !next.leaves || next.t > kMeeting) return total;
      }
    }
    return total;
  };
  Napi::Float32Array result = Napi::Float32Array::New(env, F);
  float* out = result.Data();
  tbb::parallel_for(size_t(0), F, [&](size_t f) {
    const Vec3& n = fn[f];
    out[f] = (n[0] || n[1] || n[2]) ? float(through(mid[f], Vec3{-n[0], -n[1], -n[2]})) : INFINITY;
  });
  return result;
}

}  // namespace

void InitThickness(Napi::Env env, Napi::Object exports) {
  exports.Set("wallThickness", Napi::Function::New(env, WallThickness, "wallThickness"));
}

}  // namespace foundry
