// Foundry's native geometry add-on: Manifold for Node and the Electron app.
//
// A thin layer, like the manifold-3d package's own (its bindings.cpp): plain
// numbers, arrays and typed arrays in and out. src/native/manifold.ts builds
// manifold-3d's public face on top of it, after that package's bindings.js, so
// the geometry code runs on either engine unchanged.
//
// Polygons travel as arrays of Float64Array, each x0 y0 x1 y1 ...; vectors as
// separate numbers; a mesh as an object of typed arrays (MeshGL's fields).
//
// JavaScript callbacks (warp) are called on the JavaScript thread only: the
// parallel engine is asked for a batch, and the batch is walked here.
#include <napi.h>

#include <cstring>
#include <mutex>
#include <unordered_map>
#include <string>
#include <vector>

#include "manifold/cross_section.h"
#include "manifold/manifold.h"
#include "manifold/polygon.h"

using namespace manifold;

// OpenVDB's functions (vdb.cc).
void InitVdb(Napi::Env env, Napi::Object exports);
// Wall thickness, by rays on every core (thickness.cc).
namespace foundry {
void InitThickness(Napi::Env env, Napi::Object exports);
}

namespace {

// Methods are writable and configurable, as manifold-3d's are, so code may wrap one on an object.
constexpr auto kWritable = static_cast<napi_property_attributes>(napi_writable | napi_configurable);

// ── Conversions ────────────────────────────────────────────────────────────

double Num(const Napi::Value& v, double fallback = 0) {
  return v.IsNumber() ? v.As<Napi::Number>().DoubleValue() : fallback;
}

Polygons ToPolys(const Napi::Value& value) {
  Polygons polys;
  Napi::Array list = value.As<Napi::Array>();
  polys.reserve(list.Length());
  for (uint32_t i = 0; i < list.Length(); i++) {
    Napi::Float64Array flat = list.Get(i).As<Napi::Float64Array>();
    SimplePolygon poly;
    const size_t n = flat.ElementLength() / 2;
    poly.reserve(n);
    for (size_t j = 0; j < n; j++) poly.push_back({flat[2 * j], flat[2 * j + 1]});
    polys.push_back(std::move(poly));
  }
  return polys;
}

Napi::Array FromPolys(Napi::Env env, const Polygons& polys) {
  Napi::Array out = Napi::Array::New(env, polys.size());
  for (size_t i = 0; i < polys.size(); i++) {
    Napi::Float64Array flat = Napi::Float64Array::New(env, polys[i].size() * 2);
    for (size_t j = 0; j < polys[i].size(); j++) {
      flat[2 * j] = polys[i][j].x;
      flat[2 * j + 1] = polys[i][j].y;
    }
    out.Set(i, flat);
  }
  return out;
}

template <typename T, typename A>
std::vector<T> VecOf(const Napi::Value& v) {
  std::vector<T> out;
  if (!v.IsTypedArray()) return out;
  A a = v.As<A>();
  out.resize(a.ElementLength());
  if (!out.empty()) std::memcpy(out.data(), a.Data(), out.size() * sizeof(T));
  return out;
}

template <typename A, typename T>
Napi::Value ArrayOf(Napi::Env env, const std::vector<T>& v) {
  A a = A::New(env, v.size());
  if (!v.empty()) std::memcpy(a.Data(), v.data(), v.size() * sizeof(T));
  return a;
}

MeshGL ToMesh(const Napi::Object& m) {
  MeshGL out;
  out.numProp = static_cast<uint32_t>(Num(m.Get("numProp"), 3));
  out.vertProperties = VecOf<float, Napi::Float32Array>(m.Get("vertProperties"));
  out.triVerts = VecOf<uint32_t, Napi::Uint32Array>(m.Get("triVerts"));
  out.mergeFromVert = VecOf<uint32_t, Napi::Uint32Array>(m.Get("mergeFromVert"));
  out.mergeToVert = VecOf<uint32_t, Napi::Uint32Array>(m.Get("mergeToVert"));
  out.runIndex = VecOf<uint32_t, Napi::Uint32Array>(m.Get("runIndex"));
  out.runOriginalID = VecOf<uint32_t, Napi::Uint32Array>(m.Get("runOriginalID"));
  out.runTransform = VecOf<float, Napi::Float32Array>(m.Get("runTransform"));
  out.runFlags = VecOf<uint8_t, Napi::Uint8Array>(m.Get("runFlags"));
  out.faceID = VecOf<uint32_t, Napi::Uint32Array>(m.Get("faceID"));
  out.halfedgeTangent = VecOf<float, Napi::Float32Array>(m.Get("halfedgeTangent"));
  if (m.Get("tolerance").IsNumber()) out.tolerance = static_cast<float>(Num(m.Get("tolerance")));
  return out;
}

Napi::Object FromMesh(Napi::Env env, const MeshGL& mesh) {
  Napi::Object o = Napi::Object::New(env);
  o.Set("numProp", mesh.numProp);
  o.Set("vertProperties", ArrayOf<Napi::Float32Array>(env, mesh.vertProperties));
  o.Set("triVerts", ArrayOf<Napi::Uint32Array>(env, mesh.triVerts));
  o.Set("mergeFromVert", ArrayOf<Napi::Uint32Array>(env, mesh.mergeFromVert));
  o.Set("mergeToVert", ArrayOf<Napi::Uint32Array>(env, mesh.mergeToVert));
  o.Set("runIndex", ArrayOf<Napi::Uint32Array>(env, mesh.runIndex));
  o.Set("runOriginalID", ArrayOf<Napi::Uint32Array>(env, mesh.runOriginalID));
  o.Set("runTransform", ArrayOf<Napi::Float32Array>(env, mesh.runTransform));
  o.Set("runFlags", ArrayOf<Napi::Uint8Array>(env, mesh.runFlags));
  o.Set("faceID", ArrayOf<Napi::Uint32Array>(env, mesh.faceID));
  o.Set("halfedgeTangent", ArrayOf<Napi::Float32Array>(env, mesh.halfedgeTangent));
  o.Set("tolerance", mesh.tolerance);
  return o;
}

std::string ErrorName(Manifold::Error e) {
  switch (e) {
    case Manifold::Error::NoError: return "NoError";
    case Manifold::Error::NonFiniteVertex: return "NonFiniteVertex";
    case Manifold::Error::NotManifold: return "NotManifold";
    case Manifold::Error::VertexOutOfBounds: return "VertexOutOfBounds";
    case Manifold::Error::PropertiesWrongLength: return "PropertiesWrongLength";
    case Manifold::Error::MissingPositionProperties: return "MissingPositionProperties";
    case Manifold::Error::MergeVectorsDifferentLengths: return "MergeVectorsDifferentLengths";
    case Manifold::Error::MergeIndexOutOfBounds: return "MergeIndexOutOfBounds";
    case Manifold::Error::TransformWrongLength: return "TransformWrongLength";
    case Manifold::Error::RunIndexWrongLength: return "RunIndexWrongLength";
    case Manifold::Error::FaceIDWrongLength: return "FaceIDWrongLength";
    case Manifold::Error::InvalidConstruction: return "InvalidConstruction";
    case Manifold::Error::ResultTooLarge: return "ResultTooLarge";
    case Manifold::Error::InvalidTangents: return "InvalidTangents";
    case Manifold::Error::Cancelled: return "Cancelled";
    default: return "UnknownError";
  }
}

CrossSection::FillRule FillRuleOf(int i) {
  return i == 0 ? CrossSection::FillRule::EvenOdd
         : i == 1 ? CrossSection::FillRule::NonZero
         : i == 2 ? CrossSection::FillRule::Positive
                  : CrossSection::FillRule::Negative;
}
CrossSection::JoinType JoinTypeOf(int i) {
  return i == 0 ? CrossSection::JoinType::Square
         : i == 1 ? CrossSection::JoinType::Round
         : i == 2 ? CrossSection::JoinType::Miter
                  : CrossSection::JoinType::Bevel;
}

// ── CrossSection ───────────────────────────────────────────────────────────

class NCrossSection : public Napi::ObjectWrap<NCrossSection> {
 public:
  static Napi::FunctionReference ctor;
  std::unique_ptr<CrossSection> cs;

  static Napi::Function Define(Napi::Env env) {
    return DefineClass(env, "CrossSection", {
      InstanceMethod("_add", &NCrossSection::Add, kWritable),
      InstanceMethod("_subtract", &NCrossSection::Subtract, kWritable),
      InstanceMethod("_intersect", &NCrossSection::Intersect, kWritable),
      InstanceMethod("_warp", &NCrossSection::Warp, kWritable),
      InstanceMethod("_transform", &NCrossSection::Transform, kWritable),
      InstanceMethod("_translate", &NCrossSection::Translate, kWritable),
      InstanceMethod("rotate", &NCrossSection::Rotate, kWritable),
      InstanceMethod("_scale", &NCrossSection::Scale, kWritable),
      InstanceMethod("_mirror", &NCrossSection::Mirror, kWritable),
      InstanceMethod("decompose", &NCrossSection::Decompose, kWritable),
      InstanceMethod("isEmpty", &NCrossSection::IsEmpty, kWritable),
      InstanceMethod("area", &NCrossSection::Area, kWritable),
      InstanceMethod("numVert", &NCrossSection::NumVert, kWritable),
      InstanceMethod("numContour", &NCrossSection::NumContour, kWritable),
      InstanceMethod("_bounds", &NCrossSection::Bounds, kWritable),
      InstanceMethod("_simplify", &NCrossSection::Simplify, kWritable),
      InstanceMethod("_offset", &NCrossSection::Offset, kWritable),
      InstanceMethod("_toPolygons", &NCrossSection::ToPolygons, kWritable),
      InstanceMethod("hull", &NCrossSection::Hull, kWritable),
      InstanceMethod("delete", &NCrossSection::Delete, kWritable),
    });
  }

  // new CrossSection(polygons, fillRule) or, internally, with no arguments.
  NCrossSection(const Napi::CallbackInfo& info) : Napi::ObjectWrap<NCrossSection>(info) {
    if (info.Length() >= 1 && info[0].IsArray())
      cs = std::make_unique<CrossSection>(ToPolys(info[0]), FillRuleOf(static_cast<int>(Num(info[1], 2))));
  }

  static Napi::Value Wrap(Napi::Env env, CrossSection&& value) {
    Napi::Object o = ctor.New({});
    Unwrap(o)->cs = std::make_unique<CrossSection>(std::move(value));
    return o;
  }
  static const CrossSection& Of(const Napi::Value& v) {
    NCrossSection* n = Unwrap(v.As<Napi::Object>());
    if (!n->cs) throw Napi::Error::New(v.Env(), "This CrossSection was deleted.");
    return *n->cs;
  }
  const CrossSection& self() {
    if (!cs) throw Napi::Error::New(Env(), "This CrossSection was deleted.");
    return *cs;
  }

  Napi::Value Add(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self() + Of(i[0])); }
  Napi::Value Subtract(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self() - Of(i[0])); }
  Napi::Value Intersect(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self() ^ Of(i[0])); }
  Napi::Value Warp(const Napi::CallbackInfo& i) {
    Napi::Env env = i.Env();
    Napi::Function f = i[0].As<Napi::Function>();
    return Wrap(env, self().WarpBatch([&](VecView<vec2> verts) {
      for (auto& v : verts) {
        Napi::Array a = Napi::Array::New(env, 2);
        a.Set(0u, v.x);
        a.Set(1u, v.y);
        f.Call({a});
        v.x = Num(a.Get(0u));
        v.y = Num(a.Get(1u));
      }
    }));
  }
  Napi::Value Transform(const Napi::CallbackInfo& i) {
    Napi::Array a = i[0].As<Napi::Array>();
    mat2x3 m;
    for (int col = 0; col < 3; col++)
      for (int row = 0; row < 2; row++) m[col][row] = Num(a.Get(col * 3 + row));
    return Wrap(i.Env(), self().Transform(m));
  }
  Napi::Value Translate(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Translate({Num(i[0]), Num(i[1])})); }
  Napi::Value Rotate(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Rotate(Num(i[0]))); }
  Napi::Value Scale(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Scale({Num(i[0]), Num(i[1])})); }
  Napi::Value Mirror(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Mirror({Num(i[0]), Num(i[1])})); }
  Napi::Value Decompose(const Napi::CallbackInfo& i) {
    auto parts = self().Decompose();
    Napi::Array out = Napi::Array::New(i.Env(), parts.size());
    for (size_t k = 0; k < parts.size(); k++) out.Set(k, Wrap(i.Env(), std::move(parts[k])));
    return out;
  }
  Napi::Value IsEmpty(const Napi::CallbackInfo& i) { return Napi::Boolean::New(i.Env(), self().IsEmpty()); }
  Napi::Value Area(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), self().Area()); }
  Napi::Value NumVert(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), static_cast<double>(self().NumVert())); }
  Napi::Value NumContour(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), static_cast<double>(self().NumContour())); }
  Napi::Value Bounds(const Napi::CallbackInfo& i) {
    Rect r = self().Bounds();
    Napi::Float64Array a = Napi::Float64Array::New(i.Env(), 4);
    a[0] = r.min.x; a[1] = r.min.y; a[2] = r.max.x; a[3] = r.max.y;
    return a;
  }
  Napi::Value Simplify(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Simplify(Num(i[0], 1e-6))); }
  Napi::Value Offset(const Napi::CallbackInfo& i) {
    return Wrap(i.Env(), self().Offset(Num(i[0]), JoinTypeOf(static_cast<int>(Num(i[1], 1))), Num(i[2], 2.0),
                                       static_cast<int>(Num(i[3], 0))));
  }
  Napi::Value ToPolygons(const Napi::CallbackInfo& i) { return FromPolys(i.Env(), self().ToPolygons()); }
  Napi::Value Hull(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Hull()); }
  Napi::Value Delete(const Napi::CallbackInfo& i) {
    cs.reset();
    return i.Env().Undefined();
  }
};
Napi::FunctionReference NCrossSection::ctor;

std::vector<CrossSection> CrossSectionsOf(const Napi::Value& v) {
  Napi::Array a = v.As<Napi::Array>();
  std::vector<CrossSection> out;
  out.reserve(a.Length());
  for (uint32_t k = 0; k < a.Length(); k++) out.push_back(NCrossSection::Of(a.Get(k)));
  return out;
}

// ── Manifold ───────────────────────────────────────────────────────────────

class NManifold : public Napi::ObjectWrap<NManifold> {
 public:
  static Napi::FunctionReference ctor;
  std::unique_ptr<Manifold> m;

  static Napi::Function Define(Napi::Env env) {
    return DefineClass(env, "Manifold", {
      InstanceMethod("add", &NManifold::Add, kWritable),
      InstanceMethod("subtract", &NManifold::Subtract, kWritable),
      InstanceMethod("intersect", &NManifold::Intersect, kWritable),
      InstanceMethod("split", &NManifold::Split, kWritable),
      InstanceMethod("_splitByPlane", &NManifold::SplitByPlane, kWritable),
      InstanceMethod("_trimByPlane", &NManifold::TrimByPlane, kWritable),
      InstanceMethod("minkowskiSum", &NManifold::MinkowskiSum, kWritable),
      InstanceMethod("minkowskiDifference", &NManifold::MinkowskiDifference, kWritable),
      InstanceMethod("_slice", &NManifold::Slice, kWritable),
      InstanceMethod("_project", &NManifold::Project, kWritable),
      InstanceMethod("hull", &NManifold::Hull, kWritable),
      InstanceMethod("_getMesh", &NManifold::GetMesh, kWritable),
      InstanceMethod("refine", &NManifold::Refine, kWritable),
      InstanceMethod("refineToLength", &NManifold::RefineToLength, kWritable),
      InstanceMethod("refineToTolerance", &NManifold::RefineToTolerance, kWritable),
      InstanceMethod("_smoothByNormals", &NManifold::SmoothByNormals, kWritable),
      InstanceMethod("_smoothOut", &NManifold::SmoothOut, kWritable),
      InstanceMethod("_warp", &NManifold::Warp, kWritable),
      InstanceMethod("_warpBatch", &NManifold::WarpBatch, kWritable),
      InstanceMethod("_setProperties", &NManifold::SetProperties, kWritable),
      InstanceMethod("_transform", &NManifold::Transform, kWritable),
      InstanceMethod("_translate", &NManifold::Translate, kWritable),
      InstanceMethod("_rotate", &NManifold::Rotate, kWritable),
      InstanceMethod("_scale", &NManifold::Scale, kWritable),
      InstanceMethod("_mirror", &NManifold::Mirror, kWritable),
      InstanceMethod("decompose", &NManifold::Decompose, kWritable),
      InstanceMethod("isEmpty", &NManifold::IsEmpty, kWritable),
      InstanceMethod("status", &NManifold::Status, kWritable),
      InstanceMethod("numVert", &NManifold::NumVert, kWritable),
      InstanceMethod("numEdge", &NManifold::NumEdge, kWritable),
      InstanceMethod("numTri", &NManifold::NumTri, kWritable),
      InstanceMethod("numProp", &NManifold::NumProp, kWritable),
      InstanceMethod("numPropVert", &NManifold::NumPropVert, kWritable),
      InstanceMethod("_boundingBox", &NManifold::BoundingBox, kWritable),
      InstanceMethod("tolerance", &NManifold::Tolerance, kWritable),
      InstanceMethod("setTolerance", &NManifold::SetTolerance, kWritable),
      InstanceMethod("_simplify", &NManifold::Simplify, kWritable),
      InstanceMethod("genus", &NManifold::Genus, kWritable),
      InstanceMethod("volume", &NManifold::Volume, kWritable),
      InstanceMethod("surfaceArea", &NManifold::SurfaceArea, kWritable),
      InstanceMethod("minGap", &NManifold::MinGap, kWritable),
      InstanceMethod("_rayCast", &NManifold::RayCast, kWritable),
      InstanceMethod("calculateCurvature", &NManifold::CalculateCurvature, kWritable),
      InstanceMethod("_calculateNormals", &NManifold::CalculateNormals, kWritable),
      InstanceMethod("originalID", &NManifold::OriginalID, kWritable),
      InstanceMethod("asOriginal", &NManifold::AsOriginal, kWritable),
      InstanceMethod("delete", &NManifold::Delete, kWritable),
    });
  }

  // new Manifold(mesh) or, internally, with no arguments.
  NManifold(const Napi::CallbackInfo& info) : Napi::ObjectWrap<NManifold>(info) {
    if (info.Length() >= 1 && info[0].IsObject()) m = std::make_unique<Manifold>(ToMesh(info[0].As<Napi::Object>()));
  }

  static Napi::Value Wrap(Napi::Env env, Manifold&& value) {
    Napi::Object o = ctor.New({});
    Unwrap(o)->m = std::make_unique<Manifold>(std::move(value));
    return o;
  }
  static const Manifold& Of(const Napi::Value& v) {
    NManifold* n = Unwrap(v.As<Napi::Object>());
    if (!n->m) throw Napi::Error::New(v.Env(), "This Manifold was deleted.");
    return *n->m;
  }
  const Manifold& self() {
    if (!m) throw Napi::Error::New(Env(), "This Manifold was deleted.");
    return *m;
  }
  static vec3 V3(const Napi::CallbackInfo& i, int at) { return {Num(i[at]), Num(i[at + 1]), Num(i[at + 2])}; }

  Napi::Value Add(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self() + Of(i[0])); }
  Napi::Value Subtract(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self() - Of(i[0])); }
  Napi::Value Intersect(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self() ^ Of(i[0])); }
  Napi::Value Pair(Napi::Env env, std::pair<Manifold, Manifold>&& p) {
    Napi::Array out = Napi::Array::New(env, 2);
    out.Set(0u, Wrap(env, std::move(p.first)));
    out.Set(1u, Wrap(env, std::move(p.second)));
    return out;
  }
  Napi::Value Split(const Napi::CallbackInfo& i) { return Pair(i.Env(), self().Split(Of(i[0]))); }
  Napi::Value SplitByPlane(const Napi::CallbackInfo& i) { return Pair(i.Env(), self().SplitByPlane(V3(i, 0), Num(i[3]))); }
  Napi::Value TrimByPlane(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().TrimByPlane(V3(i, 0), Num(i[3]))); }
  Napi::Value MinkowskiSum(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().MinkowskiSum(Of(i[0]))); }
  Napi::Value MinkowskiDifference(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().MinkowskiDifference(Of(i[0]))); }
  Napi::Value Slice(const Napi::CallbackInfo& i) { return FromPolys(i.Env(), self().Slice(Num(i[0]))); }
  Napi::Value Project(const Napi::CallbackInfo& i) { return FromPolys(i.Env(), self().Project()); }
  Napi::Value Hull(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Hull()); }
  Napi::Value GetMesh(const Napi::CallbackInfo& i) { return FromMesh(i.Env(), self().GetMeshGL(static_cast<int>(Num(i[0], -1)))); }
  Napi::Value Refine(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Refine(static_cast<int>(Num(i[0])))); }
  Napi::Value RefineToLength(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().RefineToLength(Num(i[0]))); }
  Napi::Value RefineToTolerance(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().RefineToTolerance(Num(i[0]))); }
  Napi::Value SmoothByNormals(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().SmoothByNormals(static_cast<int>(Num(i[0])))); }
  Napi::Value SmoothOut(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().SmoothOut(Num(i[0], 52.5), Num(i[1]))); }
  // Each vertex through the JavaScript function, one by one on this thread.
  Napi::Value Warp(const Napi::CallbackInfo& i) {
    Napi::Env env = i.Env();
    Napi::Function f = i[0].As<Napi::Function>();
    return Wrap(env, self().WarpBatch([&](VecView<vec3> verts) {
      for (auto& v : verts) {
        Napi::Array a = Napi::Array::New(env, 3);
        a.Set(0u, v.x);
        a.Set(1u, v.y);
        a.Set(2u, v.z);
        f.Call({a});
        v.x = Num(a.Get(0u));
        v.y = Num(a.Get(1u));
        v.z = Num(a.Get(2u));
      }
    }));
  }
  // All vertices at once, as a Float64Array of x y z, as manifold-3d's warpBatch.
  Napi::Value WarpBatch(const Napi::CallbackInfo& i) {
    Napi::Env env = i.Env();
    Napi::Function f = i[0].As<Napi::Function>();
    return Wrap(env, self().WarpBatch([&](VecView<vec3> verts) {
      const size_t n = verts.size();
      Napi::Float64Array flat = Napi::Float64Array::New(env, n * 3);
      for (size_t k = 0; k < n; k++) {
        flat[3 * k] = verts[k].x;
        flat[3 * k + 1] = verts[k].y;
        flat[3 * k + 2] = verts[k].z;
      }
      f.Call({flat, Napi::Number::New(env, static_cast<double>(n))});
      for (size_t k = 0; k < n; k++) verts[k] = {flat[3 * k], flat[3 * k + 1], flat[3 * k + 2]};
    }));
  }
  // The new properties of every vertex through the JavaScript function. The
  // engine may ask in parallel, so the answers are gathered first, one by one
  // on this thread, then handed over by vertex position.
  Napi::Value SetProperties(const Napi::CallbackInfo& i) {
    Napi::Env env = i.Env();
    const int numProp = static_cast<int>(Num(i[0]));
    Napi::Function f = i[1].As<Napi::Function>();
    const Manifold& m = self();
    const int oldNum = static_cast<int>(m.NumProp());
    // A vertex is known by its position and old properties, as raw bytes.
    auto keyOf = [oldNum](const vec3& pos, const double* old) {
      std::string key(reinterpret_cast<const char*>(&pos), sizeof(vec3));
      if (oldNum) key.append(reinterpret_cast<const char*>(old), sizeof(double) * oldNum);
      return key;
    };
    // First every vertex the engine asks about, gathered (it may ask from several threads).
    std::mutex lock;
    std::vector<std::pair<vec3, std::vector<double>>> asked;
    std::unordered_map<std::string, std::vector<double>> answers;
    Manifold gathered = m.SetProperties(numProp, [&](double* out, vec3 pos, const double* old) {
      for (int k = 0; k < numProp; k++) out[k] = 0;
      std::string key = keyOf(pos, old);
      std::lock_guard<std::mutex> hold(lock);
      if (answers.emplace(key, std::vector<double>()).second)
        asked.push_back({pos, std::vector<double>(old, old + oldNum)});
    });
    gathered.NumVert();  // runs it
    // Then the JavaScript function for each, one by one on this thread.
    for (auto& [pos, old] : asked) {
      Napi::Array newProp = Napi::Array::New(env, numProp), position = Napi::Array::New(env, 3), oldProp = Napi::Array::New(env, oldNum);
      for (int k = 0; k < numProp; k++) newProp.Set(k, 0.0);
      for (uint32_t c = 0; c < 3; c++) position.Set(c, pos[c]);
      for (int k = 0; k < oldNum; k++) oldProp.Set(k, old[k]);
      f.Call({newProp, position, oldProp});
      std::vector<double> value(numProp);
      for (int k = 0; k < numProp; k++) value[k] = Num(newProp.Get(k));
      answers[keyOf(pos, old.data())] = std::move(value);
    }
    // And the answers handed over, read by many threads at once; run now, while the answers are here.
    Manifold result = m.SetProperties(numProp, [&](double* out, vec3 pos, const double* old) {
      const auto& value = answers.at(keyOf(pos, old));
      for (int k = 0; k < numProp; k++) out[k] = value[k];
    });
    result.NumVert();
    return Wrap(env, std::move(result));
  }
  Napi::Value Transform(const Napi::CallbackInfo& i) {
    Napi::Array a = i[0].As<Napi::Array>();
    mat3x4 t;
    for (int col = 0; col < 4; col++)
      for (int row = 0; row < 3; row++) t[col][row] = Num(a.Get(col * 4 + row));
    return Wrap(i.Env(), self().Transform(t));
  }
  Napi::Value Translate(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Translate(V3(i, 0))); }
  Napi::Value Rotate(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Rotate(Num(i[0]), Num(i[1]), Num(i[2]))); }
  Napi::Value Scale(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Scale(V3(i, 0))); }
  Napi::Value Mirror(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Mirror(V3(i, 0))); }
  Napi::Value Decompose(const Napi::CallbackInfo& i) {
    auto parts = self().Decompose();
    Napi::Array out = Napi::Array::New(i.Env(), parts.size());
    for (size_t k = 0; k < parts.size(); k++) out.Set(k, Wrap(i.Env(), std::move(parts[k])));
    return out;
  }
  Napi::Value IsEmpty(const Napi::CallbackInfo& i) { return Napi::Boolean::New(i.Env(), self().IsEmpty()); }
  Napi::Value Status(const Napi::CallbackInfo& i) { return Napi::String::New(i.Env(), ErrorName(self().Status())); }
  Napi::Value NumVert(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), static_cast<double>(self().NumVert())); }
  Napi::Value NumEdge(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), static_cast<double>(self().NumEdge())); }
  Napi::Value NumTri(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), static_cast<double>(self().NumTri())); }
  Napi::Value NumProp(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), static_cast<double>(self().NumProp())); }
  Napi::Value NumPropVert(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), static_cast<double>(self().NumPropVert())); }
  Napi::Value BoundingBox(const Napi::CallbackInfo& i) {
    Box b = self().BoundingBox();
    Napi::Float64Array a = Napi::Float64Array::New(i.Env(), 6);
    a[0] = b.min.x; a[1] = b.min.y; a[2] = b.min.z; a[3] = b.max.x; a[4] = b.max.y; a[5] = b.max.z;
    return a;
  }
  Napi::Value Tolerance(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), self().GetTolerance()); }
  Napi::Value SetTolerance(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().SetTolerance(Num(i[0]))); }
  Napi::Value Simplify(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().Simplify(Num(i[0]))); }
  Napi::Value Genus(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), self().Genus()); }
  Napi::Value Volume(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), self().Volume()); }
  Napi::Value SurfaceArea(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), self().SurfaceArea()); }
  Napi::Value MinGap(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), self().MinGap(Of(i[0]), Num(i[1]))); }
  Napi::Value RayCast(const Napi::CallbackInfo& i) {
    auto hits = self().RayCast(V3(i, 0), V3(i, 3));
    Napi::Env env = i.Env();
    Napi::Array out = Napi::Array::New(env, hits.size());
    for (size_t k = 0; k < hits.size(); k++) {
      Napi::Object h = Napi::Object::New(env);
      h.Set("faceID", hits[k].faceID);
      h.Set("distance", hits[k].distance);
      Napi::Array p = Napi::Array::New(env, 3), n = Napi::Array::New(env, 3);
      for (uint32_t c = 0; c < 3; c++) {
        p.Set(c, hits[k].position[c]);
        n.Set(c, hits[k].normal[c]);
      }
      h.Set("position", p);
      h.Set("normal", n);
      out.Set(k, h);
    }
    return out;
  }
  Napi::Value CalculateCurvature(const Napi::CallbackInfo& i) {
    return Wrap(i.Env(), self().CalculateCurvature(static_cast<int>(Num(i[0])), static_cast<int>(Num(i[1]))));
  }
  Napi::Value CalculateNormals(const Napi::CallbackInfo& i) {
    return Wrap(i.Env(), self().CalculateNormals(static_cast<int>(Num(i[0])), Num(i[1], 52.5)));
  }
  Napi::Value OriginalID(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), self().OriginalID()); }
  Napi::Value AsOriginal(const Napi::CallbackInfo& i) { return Wrap(i.Env(), self().AsOriginal()); }
  Napi::Value Delete(const Napi::CallbackInfo& i) {
    m.reset();
    return i.Env().Undefined();
  }
};
Napi::FunctionReference NManifold::ctor;

std::vector<Manifold> ManifoldsOf(const Napi::Value& v) {
  Napi::Array a = v.As<Napi::Array>();
  std::vector<Manifold> out;
  out.reserve(a.Length());
  for (uint32_t k = 0; k < a.Length(); k++) out.push_back(NManifold::Of(a.Get(k)));
  return out;
}

// ── Free functions ─────────────────────────────────────────────────────────

Napi::Value Square(const Napi::CallbackInfo& i) {
  return NCrossSection::Wrap(i.Env(), CrossSection::Square({Num(i[0]), Num(i[1])}, i[2].ToBoolean()));
}
Napi::Value Circle(const Napi::CallbackInfo& i) {
  return NCrossSection::Wrap(i.Env(), CrossSection::Circle(Num(i[0]), static_cast<int>(Num(i[1]))));
}
Napi::Value CrossSectionBatch(const Napi::CallbackInfo& i) {
  const int op = static_cast<int>(Num(i[1]));
  auto list = CrossSectionsOf(i[0]);
  if (op == 3) return NCrossSection::Wrap(i.Env(), CrossSection::Compose(list));
  return NCrossSection::Wrap(i.Env(), CrossSection::BatchBoolean(list, static_cast<OpType>(op)));
}
// The hull of points (a flat Float64Array of x y) and of cross-sections.
Napi::Value CrossSectionHull(const Napi::CallbackInfo& i) {
  SimplePolygon pts;
  Napi::Float64Array flat = i[0].As<Napi::Float64Array>();
  for (size_t k = 0; k + 1 < flat.ElementLength(); k += 2) pts.push_back({flat[k], flat[k + 1]});
  if (i[1].IsArray())
    for (const auto& cs : CrossSectionsOf(i[1]))
      for (const auto& poly : cs.ToPolygons()) pts.insert(pts.end(), poly.begin(), poly.end());
  return NCrossSection::Wrap(i.Env(), CrossSection::Hull(pts));
}

Napi::Value Cube(const Napi::CallbackInfo& i) {
  return NManifold::Wrap(i.Env(), Manifold::Cube({Num(i[0]), Num(i[1]), Num(i[2])}, i[3].ToBoolean()));
}
Napi::Value Cylinder(const Napi::CallbackInfo& i) {
  return NManifold::Wrap(i.Env(), Manifold::Cylinder(Num(i[0]), Num(i[1]), Num(i[2], -1.0), static_cast<int>(Num(i[3])), i[4].ToBoolean()));
}
Napi::Value Sphere(const Napi::CallbackInfo& i) {
  return NManifold::Wrap(i.Env(), Manifold::Sphere(Num(i[0]), static_cast<int>(Num(i[1]))));
}
Napi::Value Tetrahedron(const Napi::CallbackInfo& i) { return NManifold::Wrap(i.Env(), Manifold::Tetrahedron()); }
Napi::Value Extrude(const Napi::CallbackInfo& i) {
  return NManifold::Wrap(i.Env(), Manifold::Extrude(ToPolys(i[0]), Num(i[1]), static_cast<int>(Num(i[2])), Num(i[3]),
                                                    {Num(i[4], 1.0), Num(i[5], 1.0)}));
}
Napi::Value Revolve(const Napi::CallbackInfo& i) {
  return NManifold::Wrap(i.Env(), Manifold::Revolve(ToPolys(i[0]), static_cast<int>(Num(i[1])), Num(i[2], 360.0)));
}
Napi::Value Smooth(const Napi::CallbackInfo& i) {
  std::vector<Smoothness> sharp;
  if (i[1].IsArray()) {
    Napi::Array a = i[1].As<Napi::Array>();
    for (uint32_t k = 0; k < a.Length(); k++) {
      Napi::Object s = a.Get(k).As<Napi::Object>();
      sharp.push_back({static_cast<size_t>(Num(s.Get("halfedge"))), Num(s.Get("smoothness"))});
    }
  }
  return NManifold::Wrap(i.Env(), Manifold::Smooth(ToMesh(i[0].As<Napi::Object>()), sharp));
}
// The surface where a JavaScript distance function crosses the level. Run on this thread only (as the
// WebAssembly build runs it), so the function is called where JavaScript can run.
Napi::Value LevelSet(const Napi::CallbackInfo& i) {
  Napi::Env env = i.Env();
  Napi::Function f = i[0].As<Napi::Function>();
  Napi::Float64Array b = i[1].As<Napi::Float64Array>();
  Box bounds{{b[0], b[1], b[2]}, {b[3], b[4], b[5]}};
  auto sdf = [&](vec3 p) {
    Napi::Array a = Napi::Array::New(env, 3);
    for (uint32_t c = 0; c < 3; c++) a.Set(c, p[c]);
    return Num(f.Call({a}));
  };
  return NManifold::Wrap(env, Manifold::LevelSet(sdf, bounds, Num(i[2]), Num(i[3]), Num(i[4], -1), false));
}
Napi::Value ManifoldBatch(const Napi::CallbackInfo& i) {
  return NManifold::Wrap(i.Env(), Manifold::BatchBoolean(ManifoldsOf(i[0]), static_cast<OpType>(static_cast<int>(Num(i[1])))));
}
// The hull of points (a flat Float64Array of x y z) and of manifolds.
Napi::Value ManifoldHull(const Napi::CallbackInfo& i) {
  std::vector<vec3> pts;
  Napi::Float64Array flat = i[0].As<Napi::Float64Array>();
  for (size_t k = 0; k + 2 < flat.ElementLength(); k += 3) pts.push_back({flat[k], flat[k + 1], flat[k + 2]});
  if (i[1].IsArray())
    for (const auto& m : ManifoldsOf(i[1])) {
      MeshGL64 mesh = m.GetMeshGL64();
      for (size_t v = 0; v < mesh.NumVert(); v++) pts.push_back(mesh.GetVertPos(v));
    }
  return NManifold::Wrap(i.Env(), Manifold::Hull(pts));
}
Napi::Value Triangulate(const Napi::CallbackInfo& i) {
  auto tris = manifold::Triangulate(ToPolys(i[0]), Num(i[1], -1), i[2].IsUndefined() ? true : i[2].ToBoolean().Value());
  Napi::Uint32Array out = Napi::Uint32Array::New(i.Env(), tris.size() * 3);
  for (size_t k = 0; k < tris.size(); k++)
    for (int c = 0; c < 3; c++) out[3 * k + c] = static_cast<uint32_t>(tris[k][c]);
  return out;
}
Napi::Value Merge(const Napi::CallbackInfo& i) {
  MeshGL mesh = ToMesh(i[0].As<Napi::Object>());
  const bool changed = mesh.Merge();
  Napi::Object out = Napi::Object::New(i.Env());
  out.Set("changed", changed);
  out.Set("mesh", changed ? FromMesh(i.Env(), mesh) : i[0]);
  return out;
}
Napi::Value ReserveIDs(const Napi::CallbackInfo& i) {
  return Napi::Number::New(i.Env(), Manifold::ReserveIDs(static_cast<uint32_t>(Num(i[0]))));
}
Napi::Value SetMinCircularAngle(const Napi::CallbackInfo& i) { Quality::SetMinCircularAngle(Num(i[0])); return i.Env().Undefined(); }
Napi::Value SetMinCircularEdgeLength(const Napi::CallbackInfo& i) { Quality::SetMinCircularEdgeLength(Num(i[0])); return i.Env().Undefined(); }
Napi::Value SetCircularSegments(const Napi::CallbackInfo& i) { Quality::SetCircularSegments(static_cast<int>(Num(i[0]))); return i.Env().Undefined(); }
Napi::Value GetCircularSegments(const Napi::CallbackInfo& i) { return Napi::Number::New(i.Env(), Quality::GetCircularSegments(Num(i[0]))); }
Napi::Value ResetToCircularDefaults(const Napi::CallbackInfo& i) { Quality::ResetToDefaults(); return i.Env().Undefined(); }

Napi::Object Init(Napi::Env env, Napi::Object exports) {
  Napi::Function cs = NCrossSection::Define(env);
  NCrossSection::ctor = Napi::Persistent(cs);
  // Kept for the life of the process: freeing them after Node has shut down would crash.
  NCrossSection::ctor.SuppressDestruct();
  Napi::Function man = NManifold::Define(env);
  NManifold::ctor = Napi::Persistent(man);
  NManifold::ctor.SuppressDestruct();
  exports.Set("CrossSection", cs);
  exports.Set("Manifold", man);
  const std::pair<const char*, Napi::Function::Callback> fns[] = {
      {"square", Square}, {"circle", Circle}, {"crossSectionBatch", CrossSectionBatch},
      {"crossSectionHull", CrossSectionHull}, {"cube", Cube}, {"cylinder", Cylinder}, {"sphere", Sphere},
      {"tetrahedron", Tetrahedron}, {"extrude", Extrude}, {"revolve", Revolve}, {"smooth", Smooth},
      {"manifoldBatch", ManifoldBatch}, {"levelSet", LevelSet}, {"manifoldHull", ManifoldHull}, {"triangulate", Triangulate},
      {"merge", Merge}, {"reserveIDs", ReserveIDs}, {"setMinCircularAngle", SetMinCircularAngle},
      {"setMinCircularEdgeLength", SetMinCircularEdgeLength}, {"setCircularSegments", SetCircularSegments},
      {"getCircularSegments", GetCircularSegments}, {"resetToCircularDefaults", ResetToCircularDefaults},
  };
  for (const auto& [name, fn] : fns) exports.Set(name, Napi::Function::New(env, fn, name));
  InitVdb(env, exports);
  foundry::InitThickness(env, exports);
  return exports;
}

}  // namespace

NODE_API_MODULE(foundry_native, Init)
