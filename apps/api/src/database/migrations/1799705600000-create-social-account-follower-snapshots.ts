import type { MigrationInterface, QueryRunner } from 'typeorm';

// Follower count of a social account at a measurement time (docs/SOCIAL_KPI.md). Follower
// growth (SOCIAL_FOLLOWER_GROWTH) is computed from these rows. Record trail columns are part
// of the table from the start (ADR-036).

export class CreateSocialAccountFollowerSnapshots1799705600000 implements MigrationInterface {
  name = 'CreateSocialAccountFollowerSnapshots1799705600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE [dbo].[social_account_follower_snapshots] (
        [id] uniqueidentifier NOT NULL
          CONSTRAINT [DF_social_account_follower_snapshots_id] DEFAULT NEWSEQUENTIALID(),
        [social_account_id] uniqueidentifier NOT NULL,
        [measured_at] datetime2(3) NOT NULL,
        [follower_count] int NOT NULL,
        [created_at] datetime2(3) NOT NULL
          CONSTRAINT [DF_social_account_follower_snapshots_created_at] DEFAULT SYSUTCDATETIME(),
        [created_by] uniqueidentifier NULL,
        [updated_at] datetime2(3) NOT NULL
          CONSTRAINT [DF_social_account_follower_snapshots_updated_at] DEFAULT SYSUTCDATETIME(),
        [updated_by] uniqueidentifier NULL,
        CONSTRAINT [PK_social_account_follower_snapshots] PRIMARY KEY ([id]),
        CONSTRAINT [FK_social_account_follower_snapshots_account]
          FOREIGN KEY ([social_account_id]) REFERENCES [dbo].[social_accounts] ([id]),
        CONSTRAINT [FK_social_account_follower_snapshots_created_by]
          FOREIGN KEY ([created_by]) REFERENCES [dbo].[employees] ([id]),
        CONSTRAINT [FK_social_account_follower_snapshots_updated_by]
          FOREIGN KEY ([updated_by]) REFERENCES [dbo].[employees] ([id]),
        CONSTRAINT [CK_social_account_follower_snapshots_follower_count]
          CHECK ([follower_count] >= 0)
      )
    `);

    // One measurement per account and time.
    await queryRunner.query(`
      CREATE UNIQUE INDEX [UX_social_account_follower_snapshots_account_time]
      ON [dbo].[social_account_follower_snapshots] ([social_account_id], [measured_at])
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE [dbo].[social_account_follower_snapshots]`);
  }
}
