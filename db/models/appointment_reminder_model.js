const { Model, DataTypes, Sequelize } = require('sequelize');
const { PATIENT_TABLE } = require('./patient_model');

const APPOINTMENT_REMINDER_TABLE = 'appointment_reminders';

const AppointmentReminderSchema = {
  id: {
    allowNull: false,
    primaryKey: true,
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
  },
  patientId: {
    allowNull: false,
    field: 'patient_id',
    type: DataTypes.UUID,
    references: {
      model: PATIENT_TABLE,
      key: 'id',
    },
    onUpdate: 'CASCADE',
    onDelete: 'CASCADE',
  },
  appointmentDate: {
    allowNull: false,
    type: DataTypes.DATEONLY,
    field: 'appointment_date',
  },
  // appointment | clinical_record | both
  source: {
    allowNull: false,
    type: DataTypes.STRING(30),
  },
  phone: {
    allowNull: true,
    type: DataTypes.STRING(20),
  },
  // enviando | enviado | omitido | error
  status: {
    allowNull: false,
    type: DataTypes.STRING(20),
  },
  errorDetail: {
    allowNull: true,
    type: DataTypes.TEXT,
    field: 'error_detail',
  },
  sentAt: {
    allowNull: true,
    type: DataTypes.DATE,
    field: 'sent_at',
  },
  createdAt: {
    allowNull: false,
    type: DataTypes.DATE,
    field: 'created_at',
    defaultValue: Sequelize.NOW,
  },
  updatedAt: {
    allowNull: false,
    type: DataTypes.DATE,
    field: 'updated_at',
    defaultValue: Sequelize.NOW,
  },
};

class AppointmentReminder extends Model {
  static associate(models) {
    this.belongsTo(models.Patient, {
      as: 'patient',
      foreignKey: 'patient_id',
    });
  }

  static config(sequelize) {
    return {
      sequelize,
      tableName: APPOINTMENT_REMINDER_TABLE,
      modelName: 'AppointmentReminder',
      timestamps: true,
      underscored: true,
      indexes: [
        {
          unique: true,
          fields: ['patient_id', 'appointment_date'],
          name: 'appointment_reminders_patient_date_unique',
        },
      ],
    };
  }
}

module.exports = {
  APPOINTMENT_REMINDER_TABLE,
  AppointmentReminderSchema,
  AppointmentReminder,
};
