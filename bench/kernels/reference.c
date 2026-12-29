// Transform and cull use four-item batches. Particle uses flat columns.
// Freestanding wasm32. The host supplies aligned, disjoint columns. The
// three vector kernels require n % 4 == 0. Grid and radix accept any n.
typedef unsigned U;
typedef float F4 __attribute__((vector_size(16)));
typedef int I4 __attribute__((vector_size(16)));
#define EXPORT(name) __attribute__((export_name(#name)))

EXPORT(transform)
void transform(const F4 *restrict a, F4 *restrict out, U count) {
    U n = count / 4;
    for (U i = 0; i < n; i++, a+=10, out+=12) {
        F4 x=a[3], y=a[4], z=a[5], w=a[6];
        F4 sx=a[7], sy=a[8], sz=a[9];
        F4 dx=x+x, dy=y+y, dz=z+z;
        F4 xx=x*dx, yy=y*dy, zz=z*dz, xy=x*dy, xz=x*dz, yz=y*dz;
        F4 wx=w*dx, wy=w*dy, wz=w*dz;
        out[0]  = (1.f-(yy+zz))*sx;
        out[1]  = (xy-wz)*sy;
        out[2]  = (xz+wy)*sz;
        out[3]  = a[0];
        out[4]  = (xy+wz)*sx;
        out[5]  = (1.f-(xx+zz))*sy;
        out[6]  = (yz-wx)*sz;
        out[7]  = a[1];
        out[8]  = (xz-wy)*sx;
        out[9]  = (yz+wx)*sy;
        out[10] = (1.f-(xx+yy))*sz;
        out[11] = a[2];
    }
}

EXPORT(cull)
void cull(const F4 *restrict a, const float *restrict planes, U len,
          I4 *restrict dst, U count) {
    U n = count / 4;
    if (len != 6) __builtin_trap();
    for (U i = 0; i < n; i++, a+=4) {
        F4 x=a[0], y=a[1], z=a[2], r=a[3];
        I4 keep = {1,1,1,1};
        for (U j = 0; j < 6; j++) {
            const float *p = planes + 4*j;
            keep &= x*p[0] + y*p[1] + z*p[2] + p[3] >= -r;
        }
        dst[i] = keep;
    }
}

EXPORT(particle)
void particle(F4 *restrict ps, float dt, U count) {
    U n = count / 4;
    for (U i = 0; i < n; i++) {
        ps[4*n+i] -= 9.81f*dt;
        ps[i]     += ps[3*n+i]*dt;
        ps[n+i]   += ps[4*n+i]*dt;
        ps[2*n+i] += ps[5*n+i]*dt;
    }
}

EXPORT(grid)
void grid(const float *restrict a, float dt, float *restrict pos,
          U *restrict heads, U *restrict links, U *restrict counts, U n) {
    for (U i = 0; i < n; i++) {
        pos[i]     = a[i] + a[2*n+i]*dt;
        pos[n+i]   = a[n+i] + a[3*n+i]*dt;
        pos[2*n+i] = a[4*n+i];
    }
    __builtin_memset(heads, 0, 16384*sizeof(U));
    for (U i = 0; i < n; i++) {
        float x = pos[i], y = pos[n+i], r = pos[2*n+i];
        U cell = (U)x + 128*(U)y, hits = 0;
        for (U row = 0; row < 3; row++) {
            U start = cell - 129 + row*128;
            for (U col = 0; col < 3; col++) {
                for (U link = heads[start+col]; link; link = links[link-1]) {
                    U j = link - 1;
                    float limit = r + pos[2*n+j];
                    if (__builtin_fabsf(x-pos[j]) <= limit &&
                        __builtin_fabsf(y-pos[n+j]) <= limit) hits++;
                }
            }
        }
        counts[i] = hits;
        links[i] = heads[cell];
        heads[cell] = i+1;
    }
}

static void digit(const U *restrict src, U *restrict dst, U n, U shift) {
    U bins[256] = {0};
    for (U i = 0; i < n; i++) bins[(src[i] >> shift) & 255]++;
    U total = 0;
    for (U j = 0; j < 256; j++) {
        U count = bins[j];
        bins[j] = total;
        total += count;
    }
    for (U i = 0; i < n; i++) {
        U key = src[i];
        dst[bins[(key >> shift) & 255]++] = key;
    }
}

EXPORT(radix)
void radix(const U *restrict keys, U *restrict tmp, U *restrict dst, U n) {
    digit(keys, tmp, n, 0);
    digit(tmp, dst, n, 8);
    digit(dst, tmp, n, 16);
    digit(tmp, dst, n, 24);
}
