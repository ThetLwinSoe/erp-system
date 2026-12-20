const { DataTypes } = require('sequelize');
const bcrypt = require('bcryptjs');

module.exports = (sequelize) => {
  const User = sequelize.define(
    'User',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      email: {
        type: DataTypes.STRING(255),
        allowNull: false,
        unique: true,
        validate: {
          isEmail: true,
        },
      },
      password: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      role: {
        type: DataTypes.STRING(20),
        defaultValue: 'staff',
        validate: {
          isIn: [['superadmin', 'admin', 'manager', 'staff', 'sale_rep']],
        },
      },
      companyId: {
        type: DataTypes.INTEGER,
        allowNull: true, // null for superadmin
        references: {
          model: 'companies',
          key: 'id',
        },
      },
      creditControlAccess: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      expenseTrackerAccess: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      // Unlike creditControlAccess/expenseTrackerAccess, this one CAN be granted to a
      // Sale Rep - see evaluateCallPlanAccess in middleware/companyScope.js.
      callPlanAccess: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      // Sub-permission of callPlanAccess: only matters for a Sale Rep (every other role was
      // never blocked from adding an unplanned visit) - see addUnplannedVisit in
      // services/callPlans.service.js.
      unplannedVisitAccess: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      // Last "Direct sale" choice made when creating a sales order (migration 011).
      directSalesEnabled: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    },
    {
      tableName: 'users',
      timestamps: true,
      hooks: {
        beforeCreate: async (user) => {
          if (user.password) {
            user.password = await bcrypt.hash(user.password, 10);
          }
        },
        beforeUpdate: async (user) => {
          if (user.changed('password')) {
            user.password = await bcrypt.hash(user.password, 10);
          }
        },
      },
    }
  );

  User.prototype.comparePassword = async function (candidatePassword) {
    return bcrypt.compare(candidatePassword, this.password);
  };

  User.prototype.toJSON = function () {
    const values = { ...this.get() };
    delete values.password;
    return values;
  };

  return User;
};
