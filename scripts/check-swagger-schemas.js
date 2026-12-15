/**
 * Verifies that every entity/DTO class can be turned into an OpenAPI schema.
 * Run AFTER `npm run build` (it reads the compiled output in ./dist, where the
 * @nestjs/swagger CLI plugin has generated its metadata).
 *
 * It catches the startup crash "A circular dependency has been detected (property key: ...)",
 * which happens when a property has an inline object type that the plugin cannot resolve.
 * Fix such a property with an explicit @ApiProperty({ type: 'array', items: {...} }).
 */
require('reflect-metadata');
const fs = require('fs');
const path = require('path');
const { NestFactory } = require('@nestjs/core');
const { Controller, Get, Module } = require('@nestjs/common');
const { SwaggerModule, DocumentBuilder, ApiOkResponse } = require('@nestjs/swagger');

const distDir = path.resolve(__dirname, '..', 'dist');
if (!fs.existsSync(distDir)) {
  console.error('dist/ not found. Run "npm run build" first.');
  process.exit(1);
}

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
  );

const files = walk(distDir).filter((f) => /\.(entity|dto)\.js$/.test(f));

(async () => {
  const failures = [];
  let checked = 0;

  for (const file of files) {
    let mod;
    try {
      mod = require(file);
    } catch (err) {
      failures.push(`${path.relative(distDir, file)}: cannot be loaded (${err.message})`);
      continue;
    }
    for (const [name, cls] of Object.entries(mod)) {
      if (typeof cls !== 'function' || typeof cls._OPENAPI_METADATA_FACTORY !== 'function') continue;
      checked++;

      class Probe {
        run() {}
      }
      Reflect.decorate([Get('probe'), ApiOkResponse({ type: cls })], Probe.prototype, 'run',
        Reflect.getOwnPropertyDescriptor(Probe.prototype, 'run'));
      Reflect.decorate([Controller('probe')], Probe);
      class ProbeModule {}
      Reflect.decorate([Module({ controllers: [Probe] })], ProbeModule);

      try {
        const app = await NestFactory.create(ProbeModule, { logger: false });
        SwaggerModule.createDocument(app, new DocumentBuilder().build());
        await app.close();
      } catch (err) {
        failures.push(`${path.relative(distDir, file)} :: ${name}: ${err.message.split('\n')[0]}`);
      }
    }
  }

  if (failures.length) {
    console.error(`Swagger schema check FAILED (${failures.length} of ${checked} classes):`);
    failures.forEach((f) => console.error(` - ${f}`));
    process.exit(1);
  }
  console.log(`Swagger schema check passed (${checked} classes).`);
  process.exit(0);
})();
