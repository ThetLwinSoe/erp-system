const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const CallPlanVisit = sequelize.define(
    'CallPlanVisit',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      // Denormalised from the plan, for scoped queries (e.g. the map endpoint, Phase 4).
      companyId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: 'companies',
          key: 'id',
        },
      },
      callPlanId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: 'call_plans',
          key: 'id',
        },
      },
      customerId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: 'customers',
          key: 'id',
        },
      },
      // Planned order (1..n) within the plan.
      sequence: {
        type: DataTypes.SMALLINT,
        allowNull: false,
      },
      plannedTime: {
        type: DataTypes.TIME,
        allowNull: true,
      },
      objective: {
        type: DataTypes.STRING(30),
        allowNull: true,
      },
      isUnplanned: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'planned',
      },
      // Phase 2+ fields (check-in/out, GPS, sync) - unused by any Phase 1 endpoint, but
      // created now so Phase 2 doesn't need another migration.
      checkInAt: { type: DataTypes.DATE, allowNull: true },
      checkInLat: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
      checkInLng: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
      checkInAccuracyM: { type: DataTypes.INTEGER, allowNull: true },
      checkOutAt: { type: DataTypes.DATE, allowNull: true },
      checkOutLat: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
      checkOutLng: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
      checkOutAccuracyM: { type: DataTypes.INTEGER, allowNull: true },
      locationStatus: { type: DataTypes.STRING(20), allowNull: true },
      outcome: { type: DataTypes.STRING(30), allowNull: true },
      notes: { type: DataTypes.TEXT, allowNull: true },
      skipReason: { type: DataTypes.STRING(255), allowNull: true },
      serverCheckInAt: { type: DataTypes.DATE, allowNull: true },
      serverCheckOutAt: { type: DataTypes.DATE, allowNull: true },
      // Idempotency key for offline replays (Phase 3) - unused in Phase 1.
      clientUuid: {
        type: DataTypes.UUID,
        allowNull: true,
        unique: true,
      },
    },
    {
      tableName: 'call_plan_visits',
      timestamps: true,
    }
  );

  return CallPlanVisit;
};
