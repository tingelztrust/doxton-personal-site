import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "music_recommendations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"content" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "license" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar DEFAULT '开源协议与内容授权' NOT NULL,
  	"intro" varchar DEFAULT '本网站使用的项目源码以 MIT License 开源，可使用、复制、修改、合并、发布、分发、再许可和销售；分发时须保留原版权与许可声明。软件按原样提供，不作保证。',
  	"content_notice" varchar DEFAULT 'MIT 仅覆盖本项目源码，不自动授予网站文章、访客留言、图片、音乐、商标及其他第三方素材的版权。原创内容如无另行说明，版权归作者所有；转载或商用请先取得相应授权。访客荐歌不代表本站获得音源传播许可。',
  	"content" jsonb,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "guestbook" ADD COLUMN "pinned" boolean DEFAULT false;
  ALTER TABLE "guestbook" ADD COLUMN "featured" boolean DEFAULT false;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "music_recommendations_id" integer;
  CREATE INDEX "music_recommendations_updated_at_idx" ON "music_recommendations" USING btree ("updated_at");
  CREATE INDEX "music_recommendations_created_at_idx" ON "music_recommendations" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_music_recommendations_fk" FOREIGN KEY ("music_recommendations_id") REFERENCES "public"."music_recommendations"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "guestbook_pinned_idx" ON "guestbook" USING btree ("pinned");
  CREATE INDEX "guestbook_featured_idx" ON "guestbook" USING btree ("featured");
  CREATE INDEX "payload_locked_documents_rels_music_recommendations_id_idx" ON "payload_locked_documents_rels" USING btree ("music_recommendations_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_music_recommendations_fk";
   ALTER TABLE "music_recommendations" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "license" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "music_recommendations" CASCADE;
  DROP TABLE "license" CASCADE;
  
  DROP INDEX "guestbook_pinned_idx";
  DROP INDEX "guestbook_featured_idx";
  DROP INDEX "payload_locked_documents_rels_music_recommendations_id_idx";
  ALTER TABLE "guestbook" DROP COLUMN "pinned";
  ALTER TABLE "guestbook" DROP COLUMN "featured";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "music_recommendations_id";`)
}
