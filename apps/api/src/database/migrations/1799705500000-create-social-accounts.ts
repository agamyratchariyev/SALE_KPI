import type { MigrationInterface, QueryRunner } from 'typeorm';

// Social media accounts of employees (docs/SOCIAL_KPI.md). The responsible employee sees the
// account's progress and publications; module permissions (employee_accesses) decide the rest.
// Record trail columns are part of the table from the start (ADR-036).

export class CreateSocialAccounts1799705500000 implements MigrationInterface {
  name = 'CreateSocialAccounts1799705500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE [dbo].[social_accounts] (
        [id] uniqueidentifier NOT NULL
          CONSTRAINT [DF_social_accounts_id] DEFAULT NEWSEQUENTIALID(),
        [responsible_employee_id] uniqueidentifier NULL,
        [platform] nvarchar(16) NOT NULL,
        [display_name] nvarchar(100) NOT NULL,
        [username] nvarchar(100) NULL,
        [profile_url] nvarchar(500) NULL,
        [avatar_file_id] uniqueidentifier NULL,
        [is_active] bit NOT NULL
          CONSTRAINT [DF_social_accounts_is_active] DEFAULT 1,
        [created_at] datetime2(3) NOT NULL
          CONSTRAINT [DF_social_accounts_created_at] DEFAULT SYSUTCDATETIME(),
        [created_by] uniqueidentifier NULL,
        [updated_at] datetime2(3) NOT NULL
          CONSTRAINT [DF_social_accounts_updated_at] DEFAULT SYSUTCDATETIME(),
        [updated_by] uniqueidentifier NULL,
        CONSTRAINT [PK_social_accounts] PRIMARY KEY ([id]),
        CONSTRAINT [FK_social_accounts_responsible_employee]
          FOREIGN KEY ([responsible_employee_id]) REFERENCES [dbo].[employees] ([id]),
        CONSTRAINT [FK_social_accounts_avatar]
          FOREIGN KEY ([avatar_file_id]) REFERENCES [dbo].[files] ([id]) ON DELETE SET NULL,
        CONSTRAINT [FK_social_accounts_created_by]
          FOREIGN KEY ([created_by]) REFERENCES [dbo].[employees] ([id]),
        CONSTRAINT [FK_social_accounts_updated_by]
          FOREIGN KEY ([updated_by]) REFERENCES [dbo].[employees] ([id]),
        CONSTRAINT [CK_social_accounts_platform]
          CHECK ([platform] IN ('instagram', 'tiktok')),
        CONSTRAINT [CK_social_accounts_display_name_not_blank]
          CHECK (LEN([display_name]) > 0)
      )
    `);

    // The same platform account is registered once.
    await queryRunner.query(`
      CREATE UNIQUE INDEX [UX_social_accounts_platform_username]
      ON [dbo].[social_accounts] ([platform], [username])
      WHERE [username] IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE INDEX [IX_social_accounts_responsible_employee]
      ON [dbo].[social_accounts] ([responsible_employee_id])
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE [dbo].[social_accounts]`);
  }
}
