window.airconScheduleAdmin = {
    renderForm() {
        return window.airconScheduleShared.render('admin');
    },

    save() {
        window.airconScheduleShared.save();
        alert('Success! The aircon maintenance schedule has been saved.');
    }
};
